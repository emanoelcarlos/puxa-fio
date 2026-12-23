import {
  DEFAULT_CABLE_MARGIN_PERCENT,
  DEFAULT_CEILING_HEIGHT_METERS,
  PIXELS_PER_METER,
  UNASSIGNED_ROOM,
} from '../constants/editor';
import { SYMBOL_CATALOG } from '../constants/symbolCatalog';
import type {
  CableSummaryEntry,
  CircuitSummary,
  ConduitFillInfo,
  ConduitSummaryEntry,
  ElectricalAuditIssue,
  MainSupplySummary,
  PhaseLoadEntry,
  ProjectSchedule,
  RoomNbrCompliance,
} from '../types/editor';
import type {
  BreakerCurve,
  BreakerPoles,
  CircuitPhaseAssignment,
  CircuitVoltage,
  ConduitDiameterMm,
  ConduitItem,
  ConduitMaterial,
  ConduitWires,
  ProjectDocument,
  RoomTextItem,
  SelectionRef,
  SupplySystem,
  SymbolItem,
} from '../types/project';
import { getProjectFloors } from './floors';
import {
  computePolygonAreaM2,
  computePolygonPerimeterM,
  getQuadraticBezierLength,
  isPointInPolygon,
} from './geometry';
import { getDefaultSectionsForSwitch, isMultiSwitchSymbol, isOutletSymbol } from './normalize';

const SWITCH_SECTION_NAMES: Record<string, string> = {
  simple: 'Simples',
  parallel: 'Paralelo',
  inter: 'Intermediário',
  bipolar: 'Bipolar',
};

export function circuitTagMatches(tag: string | undefined, circuitKey: string): boolean {
  const target = circuitKey.trim().toUpperCase();
  if (!tag || !target) return false;
  return tag
    .toUpperCase()
    .split(/[/,;\s]+/)
    .some((token) => token.trim() === target);
}

export function getAutoSymbolRoomName(symbol: SymbolItem, texts: RoomTextItem[]): string {
  if (!texts || texts.length === 0) return UNASSIGNED_ROOM;

  // Prefer geometric polygon containment when room polygons are defined
  for (const t of texts) {
    if (Array.isArray(t.polygon) && t.polygon.length >= 3) {
      if (isPointInPolygon(symbol.x, symbol.y, t.polygon)) {
        return String(t.label || 'AMBIENTE').trim().toUpperCase();
      }
    }
  }

  let bestRoom = UNASSIGNED_ROOM;
  let bestDist = Infinity;

  for (const t of texts) {
    const d = Math.hypot(symbol.x - t.x, symbol.y - t.y);
    if (d < bestDist) {
      bestDist = d;
      bestRoom = String(t.label || 'AMBIENTE').trim().toUpperCase();
    }
  }

  return bestRoom;
}

export function getSymbolRoomName(symbol: SymbolItem, texts: RoomTextItem[]): string {
  if (symbol.customRoom && String(symbol.customRoom).trim()) {
    return String(symbol.customRoom).trim().toUpperCase();
  }
  return getAutoSymbolRoomName(symbol, texts);
}

export function getBomItemLabel(symbol: SymbolItem): string | null {
  const meta = SYMBOL_CATALOG[symbol.type];
  if (!meta || meta.isArch) return null;

  if (isMultiSwitchSymbol(symbol.type)) {
    const secs =
      Array.isArray(symbol.sections) && symbol.sections.length > 0
        ? symbol.sections
        : getDefaultSectionsForSwitch(symbol.type);

    const counts: Record<string, number> = {};
    for (const sec of secs) {
      const label = SWITCH_SECTION_NAMES[sec] || String(sec);
      counts[label] = (counts[label] || 0) + 1;
    }

    const breakdown = Object.entries(counts)
      .map(([label, qty]) => `${qty} ${label}`)
      .join(', ');
    return `${meta.name} (${breakdown})`;
  }

  return meta.name;
}

export function parseRoomAreaM2(areaText: string | undefined): number | null {
  if (!areaText) return null;
  const match = areaText.match(/(\d+(?:[.,]\d+)?)/);
  if (!match) return null;
  const value = parseFloat(match[1].replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function computeRoomNbrMinimums(
  roomName: string,
  areaM2: number,
  perimeterMeters?: number
): { requiredLightingVA: number; requiredTugCount: number } {
  const requiredLightingVA =
    areaM2 <= 6 ? 100 : 100 + Math.floor((areaM2 - 6) / 4) * 60;

  const effectivePerimeter =
    typeof perimeterMeters === 'number' && Number.isFinite(perimeterMeters) && perimeterMeters > 0
      ? perimeterMeters
      : 4 * Math.sqrt(areaM2);
  let requiredTugCount = 1;

  if (/banh|lavabo|\bwc\b/i.test(roomName)) {
    requiredTugCount = 1;
  } else if (/cozinh|copa|servi[cç]|lavand/i.test(roomName)) {
    requiredTugCount = Math.max(2, Math.ceil(effectivePerimeter / 3.5));
  } else if (/varand|sacad|garag|hall|corredor|circula/i.test(roomName)) {
    requiredTugCount = 1;
  } else if (areaM2 > 6) {
    requiredTugCount = Math.max(1, Math.ceil(effectivePerimeter / 5));
  }

  return { requiredLightingVA, requiredTugCount };
}

// NBR 5410 Table 42 grouping correction factor (Method B1, enclosed in conduit)
export function getGroupingCorrectionFactor(groupedCircuits: number): number {
  if (groupedCircuits <= 1) return 1.0;
  if (groupedCircuits === 2) return 0.8;
  if (groupedCircuits === 3) return 0.7;
  if (groupedCircuits === 4) return 0.65;
  if (groupedCircuits === 5) return 0.6;
  return 0.55;
}

// NBR 5410 Table 36 B1 copper 70°C PVC base ampacity (2 loaded conductors)
const COPPER_AMPACITY_B1: Array<{ gauge: string; mm2: number; ampacity: number }> = [
  { gauge: '1,5mm²', mm2: 1.5, ampacity: 17.5 },
  { gauge: '2,5mm²', mm2: 2.5, ampacity: 24.0 },
  { gauge: '4,0mm²', mm2: 4.0, ampacity: 32.0 },
  { gauge: '6,0mm²', mm2: 6.0, ampacity: 41.0 },
  { gauge: '10,0mm²', mm2: 10.0, ampacity: 57.0 },
  { gauge: '16,0mm²', mm2: 16.0, ampacity: 76.0 },
  { gauge: '25,0mm²', mm2: 25.0, ampacity: 101.0 },
];

// Copper resistivity at 70°C PVC (Ω·mm²/m)
const COPPER_RESISTIVITY_70C = 0.0217;

export function computeVoltageDropPercent(
  currentAmps: number,
  voltage: CircuitVoltage,
  distanceMeters: number,
  gaugeMm2: number,
  isThreePhase = false
): number {
  if (currentAmps <= 0 || voltage <= 0 || distanceMeters <= 0 || gaugeMm2 <= 0) return 0;
  const factor = isThreePhase ? Math.sqrt(3) : 2;
  const deltaV = (factor * COPPER_RESISTIVITY_70C * distanceMeters * currentAmps) / gaugeMm2;
  return (deltaV / voltage) * 100;
}

export function recommendGaugeForVoltageDrop(
  currentAmps: number,
  voltage: CircuitVoltage,
  distanceMeters: number,
  currentGaugeMm2: number,
  isThreePhase = false,
  maxDropPercent = 4.0
): string {
  for (const row of COPPER_AMPACITY_B1) {
    if (row.mm2 < currentGaugeMm2) continue;
    const drop = computeVoltageDropPercent(currentAmps, voltage, distanceMeters, row.mm2, isThreePhase);
    if (drop <= maxDropPercent) return row.gauge;
  }
  return '25,0mm²';
}

export function computeCircuitSizing(
  va: number,
  voltage: CircuitVoltage,
  points: number,
  isLightingOnly: boolean,
  groupingFactor = 1.0
): {
  currentAmps: number;
  suggestedBreakerAmps: number;
  suggestedGauge: string;
  overloadWarning: string | null;
} {
  const currentAmps = va / voltage;

  let suggestedBreakerAmps = 10;
  let suggestedGauge = isLightingOnly ? '1,5mm²' : '2,5mm²';

  if (currentAmps <= 10 && isLightingOnly) {
    suggestedBreakerAmps = 10;
    suggestedGauge = '1,5mm²';
  } else if (currentAmps <= 16) {
    suggestedBreakerAmps = 16;
    suggestedGauge = '2,5mm²';
  } else if (currentAmps <= 20) {
    suggestedBreakerAmps = 20;
    suggestedGauge = '2,5mm²';
  } else if (currentAmps <= 25) {
    suggestedBreakerAmps = 25;
    suggestedGauge = '4,0mm²';
  } else if (currentAmps <= 32) {
    suggestedBreakerAmps = 32;
    suggestedGauge = '6,0mm²';
  } else if (currentAmps <= 40) {
    suggestedBreakerAmps = 40;
    suggestedGauge = '6,0mm²';
  } else if (currentAmps <= 50) {
    suggestedBreakerAmps = 50;
    suggestedGauge = '10,0mm²';
  } else {
    suggestedBreakerAmps = 63;
    suggestedGauge = '16,0mm²';
  }

  // Apply NBR 5410 grouping derating factor to conductor ampacity
  if (groupingFactor > 0 && groupingFactor < 1) {
    const baseMm2 = parseFloat(suggestedGauge.replace(',', '.')) || 2.5;
    const minNeededAmpacity = currentAmps / groupingFactor;
    for (const row of COPPER_AMPACITY_B1) {
      if (row.mm2 < baseMm2) continue;
      if (row.ampacity >= minNeededAmpacity) {
        suggestedGauge = row.gauge;
        break;
      }
      suggestedGauge = row.gauge;
    }
  }

  let overloadWarning: string | null = null;
  if (isLightingOnly && currentAmps > 10) {
    overloadWarning = 'Acima de 10 A para iluminação (considere dividir o circuito)';
  } else if (!isLightingOnly && points > 1 && currentAmps > 20) {
    overloadWarning = 'Circuito compartilhado acima de 20 A (considere dividir ou usar 220V)';
  } else if (currentAmps > 50) {
    overloadWarning = 'Corrente acima de 50 A (verifique o dimensionamento)';
  }

  return { currentAmps, suggestedBreakerAmps, suggestedGauge, overloadWarning };
}

const ENDPOINT_SNAP_TOLERANCE_PX = 22;

export function getSymbolMountingHeightMeters(
  symbol: SymbolItem,
  ceilingHeightMeters: number
): number | null {
  const meta = SYMBOL_CATALOG[symbol.type];
  if (!meta || meta.isArch || meta.category === 'protection') return null;

  switch (symbol.type) {
    case 'light_ceiling':
    case 'light_recessed':
    case 'light_tubular':
    case 'light_tubular_emb':
    case 'light_spot':
    case 'box_ceiling':
    case 'sensor_presence':
      return ceilingHeightMeters;

    case 'outlet_low':
      return 0.3;
    case 'outlet_mid':
    case 'outlet_tue':
      return 1.3;
    case 'outlet_high':
      return 2.0;
    case 'outlet_double':
    case 'outlet_triple':
      if (symbol.outletHeight === 'high') return 2.0;
      if (symbol.outletHeight === 'mid') return 1.3;
      return 0.3;

    case 'outlet_floor':
    case 'box_floor':
    case 'push_bell_floor':
      return 0;

    case 'switch_simple':
    case 'switch_bipolar':
    case 'switch_parallel':
    case 'switch_inter':
    case 'switch_double':
    case 'switch_triple':
    case 'switch_outlet':
    case 'push_minuteria':
    case 'push_bell':
    case 'dimmer':
    case 'intercom':
      return 1.1;

    case 'light_wall':
    case 'light_emergency':
    case 'ac_point':
    case 'bell_siren':
      return Math.min(2.2, ceilingHeightMeters);

    case 'qdc':
    case 'qdc_aparente':
    case 'qglf_embutido':
    case 'qglf_aparente':
    case 'meter_kwh':
    case 'box_wall':
      return 1.5;

    case 'internet_point':
    case 'tv_point':
    case 'tel_ext':
    case 'tel_int':
    case 'motor':
    case 'transformer':
      return 0.3;

    default:
      return null;
  }
}

function resolveConduitEndpointSymbol(
  x: number,
  y: number,
  explicitId: string | undefined,
  symbolById: Map<string, SymbolItem>,
  symbols: SymbolItem[]
): SymbolItem | null {
  if (explicitId) {
    const found = symbolById.get(explicitId);
    if (found) return found;
  }
  let best: SymbolItem | null = null;
  let bestDist = ENDPOINT_SNAP_TOLERANCE_PX;
  for (const s of symbols) {
    const meta = SYMBOL_CATALOG[s.type];
    if (!meta || meta.isArch || meta.category === 'protection') continue;
    const dist = Math.hypot(s.x - x, s.y - y);
    if (dist <= bestDist) {
      bestDist = dist;
      best = s;
    }
  }
  return best;
}

export function computeConduitVerticalMeters(
  conduit: ConduitItem,
  symbols: SymbolItem[],
  ceilingHeightMeters: number,
  symbolById?: Map<string, SymbolItem>
): number {
  const map = symbolById ?? new Map(symbols.map((s) => [s.id, s]));
  const startSym = resolveConduitEndpointSymbol(
    conduit.x1,
    conduit.y1,
    conduit.startSymbolId,
    map,
    symbols
  );
  const endSym = resolveConduitEndpointSymbol(
    conduit.x2,
    conduit.y2,
    conduit.endSymbolId,
    map,
    symbols
  );

  const h1 = startSym ? getSymbolMountingHeightMeters(startSym, ceilingHeightMeters) : null;
  const h2 = endSym ? getSymbolMountingHeightMeters(endSym, ceilingHeightMeters) : null;

  if (conduit.style === 'wall') {
    if (h1 !== null && h2 !== null) {
      return Math.abs(h1 - h2);
    }
    return 0;
  }

  // Ceiling-recessed or surface-mounted runs drop down from ceiling height to each wall-mounted point
  let vertical = 0;
  if (h1 !== null && h1 < ceilingHeightMeters) {
    vertical += ceilingHeightMeters - h1;
  }
  if (h2 !== null && h2 < ceilingHeightMeters) {
    vertical += ceilingHeightMeters - h2;
  }
  return vertical;
}

// External cable diameter (mm) for PVC 750V flexible conductors (NBR NM 247-3)
const WIRE_OUTER_DIAMETER_MM: Array<[number, number]> = [
  [1.5, 3.0],
  [2.5, 3.6],
  [4.0, 4.3],
  [6.0, 5.0],
  [10.0, 6.4],
  [16.0, 7.8],
];

// Internal conduit diameter (mm) by material and nominal diameter
const CONDUIT_INTERNAL_DIAMETER_MM: Record<ConduitMaterial, Record<ConduitDiameterMm, number>> = {
  corrugated: { 20: 15.0, 25: 19.5, 32: 25.5 },
  rigid: { 20: 16.4, 25: 21.2, 32: 27.6 },
};

const CONDUIT_DIAMETER_INCHES: Record<ConduitDiameterMm, string> = {
  20: '3/4"',
  25: '1"',
  32: '1¼"',
};

export function formatConduitSpecLabel(
  material: ConduitMaterial,
  diameterMm: ConduitDiameterMm
): string {
  const matLabel = material === 'rigid' ? 'Rígido PVC' : 'Corrugado';
  return `Eletroduto ${matLabel} Ø ${diameterMm} mm (${CONDUIT_DIAMETER_INCHES[diameterMm]})`;
}

export function getWireExternalAreaMm2(gaugeStr: string | undefined): number {
  const parsed = parseFloat(String(gaugeStr || '2.5').replace(',', '.'));
  const gauge = Number.isFinite(parsed) && parsed > 0 ? parsed : 2.5;
  let outerDiam = 3.6;
  for (const [g, d] of WIRE_OUTER_DIAMETER_MM) {
    if (gauge <= g + 0.05) {
      outerDiam = d;
      break;
    }
    outerDiam = d;
  }
  const r = outerDiam / 2;
  return Math.PI * r * r;
}

export function computeConduitFill(conduit: ConduitItem): ConduitFillInfo {
  const phase = Math.max(0, Number(conduit.wires?.phase) || 0);
  const neutral = Math.max(0, Number(conduit.wires?.neutral) || 0);
  const ground = Math.max(0, Number(conduit.wires?.ground) || 0);
  const returnW = Math.max(0, Number(conduit.wires?.returnW) || 0);
  const totalWires = phase + neutral + ground + returnW;

  const maxFillPercent = totalWires <= 1 ? 53 : totalWires === 2 ? 31 : 40;
  const material: ConduitMaterial = conduit.material === 'rigid' ? 'rigid' : 'corrugated';
  const diameterMm: ConduitDiameterMm =
    conduit.diameterMm === 25 || conduit.diameterMm === 32 ? conduit.diameterMm : 20;

  if (totalWires === 0) {
    return {
      totalWires: 0,
      fillPercent: 0,
      maxFillPercent,
      isOverfilled: false,
      recommendedDiameterMm: diameterMm,
    };
  }

  const totalWireArea = totalWires * getWireExternalAreaMm2(conduit.gauge);
  const areaFor = (d: ConduitDiameterMm) => {
    const inner = CONDUIT_INTERNAL_DIAMETER_MM[material][d];
    return Math.PI * (inner / 2) * (inner / 2);
  };

  const fillPercent = (totalWireArea / areaFor(diameterMm)) * 100;
  const isOverfilled = fillPercent > maxFillPercent;

  const candidates: ConduitDiameterMm[] = [20, 25, 32];
  let recommendedDiameterMm: ConduitDiameterMm = 32;
  for (const cand of candidates) {
    if ((totalWireArea / areaFor(cand)) * 100 <= maxFillPercent) {
      recommendedDiameterMm = cand;
      break;
    }
  }

  return {
    totalWires,
    fillPercent,
    maxFillPercent,
    isOverfilled,
    recommendedDiameterMm,
  };
}

function parseCommandTokens(command: string | undefined): string[] {
  if (!command) return [];
  return command
    .toLowerCase()
    .split(/[,;/\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function parseCircuitTokens(circuit: string | undefined): string[] {
  if (!circuit) return [];
  return circuit
    .toUpperCase()
    .split(/[/,;\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function parseGaugeMm2(gauge: string | undefined): number {
  const n = parseFloat(String(gauge || '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

const CONTROL_SYMBOL_TYPES = new Set([
  'sensor_presence',
  'dimmer',
  'push_minuteria',
]);

function isSwitchOrControlSymbol(type: string): boolean {
  return isMultiSwitchSymbol(type) || CONTROL_SYMBOL_TYPES.has(type);
}

function isConnectablePointSymbol(symbol: SymbolItem): boolean {
  const meta = SYMBOL_CATALOG[symbol.type];
  if (!meta || meta.isArch || meta.category === 'protection') return false;
  if (
    symbol.type === 'qdc' ||
    symbol.type === 'qdc_aparente' ||
    symbol.type === 'qglf_embutido' ||
    symbol.type === 'qglf_aparente' ||
    symbol.type === 'meter_kwh'
  ) {
    return false;
  }
  return true;
}

export function isLoadSymbolType(type: string): boolean {
  return (
    type.startsWith('light_') ||
    isOutletSymbol(type) ||
    type === 'switch_outlet' ||
    type === 'ac_point' ||
    type === 'motor' ||
    type === 'bell_siren'
  );
}

export function isWetAreaRoom(roomName: string): boolean {
  return /banh|lavabo|\bwc\b|cozinh|servi[cç]|lavand|extern|varand|sacad|garag|quintal|piscin|churras/i.test(
    roomName
  );
}

export function computeElectricalAudit(
  slices: Array<{
    prefix: string;
    symbols: SymbolItem[];
    conduits: ConduitItem[];
  }>,
  circuits: Record<string, CircuitSummary>
): ElectricalAuditIssue[] {
  const issues: ElectricalAuditIssue[] = [];

  for (let si = 0; si < slices.length; si++) {
    const slice = slices[si];
    const floorTag = slice.prefix ? slice.prefix.replace(/\s*—\s*$/, '') : '';
    const floorPrefix = floorTag ? `[${floorTag}] ` : '';

    // 1. Switch <-> Light command cross-check
    const lightCmdMap = new Map<string, SelectionRef[]>();
    const switchCmdMap = new Map<string, SelectionRef[]>();

    for (const s of slice.symbols) {
      const tokens = parseCommandTokens(s.command);
      if (tokens.length === 0) continue;
      if (s.type.startsWith('light_')) {
        for (const tok of tokens) {
          const list = lightCmdMap.get(tok) || [];
          list.push({ id: s.id, kind: 'symbol' });
          lightCmdMap.set(tok, list);
        }
      } else if (isSwitchOrControlSymbol(s.type)) {
        for (const tok of tokens) {
          const list = switchCmdMap.get(tok) || [];
          list.push({ id: s.id, kind: 'symbol' });
          switchCmdMap.set(tok, list);
        }
      }
    }

    for (const [tok, refs] of switchCmdMap.entries()) {
      if (!lightCmdMap.has(tok)) {
        issues.push({
          id: `orphan_sw_${si}_${tok}`,
          kind: 'orphan-switch-command',
          severity: 'warning',
          title: `${floorPrefix}Comando "${tok}" sem luminária`,
          detail: `${refs.length === 1 ? '1 interruptor' : `${refs.length} interruptores`} sem ponto de luz correspondente`,
          targets: refs,
        });
      }
    }

    for (const [tok, refs] of lightCmdMap.entries()) {
      if (!switchCmdMap.has(tok)) {
        issues.push({
          id: `orphan_lt_${si}_${tok}`,
          kind: 'orphan-light-command',
          severity: 'warning',
          title: `${floorPrefix}Luminária "${tok}" sem interruptor`,
          detail: `${refs.length === 1 ? '1 ponto de luz' : `${refs.length} pontos de luz`} sem comando associado`,
          targets: refs,
        });
      }
    }

    // 2. Conduit wire gauge smaller than circuit minimum & overfill check
    for (const c of slice.conduits) {
      const conduitGaugeNum = parseGaugeMm2(c.gauge);
      if (conduitGaugeNum > 0) {
        const circuitTokens = parseCircuitTokens(c.circuit);
        let requiredGaugeNum = 0;
        let requiredGaugeLabel = '';
        let culpritCircuit = '';

        for (const ck of circuitTokens) {
          const summary = circuits[ck];
          if (!summary) continue;
          const minNum = parseGaugeMm2(summary.suggestedGauge);
          if (minNum > requiredGaugeNum) {
            requiredGaugeNum = minNum;
            requiredGaugeLabel = summary.suggestedGauge;
            culpritCircuit = ck;
          }
        }

        if (requiredGaugeNum > 0 && conduitGaugeNum + 0.01 < requiredGaugeNum) {
          const normGauge = String(c.gauge || '').replace('.', ',');
          issues.push({
            id: `gauge_${si}_${c.id}`,
            kind: 'conduit-gauge-undersized',
            severity: 'error',
            title: `${floorPrefix}Bitola abaixo do mínimo (${culpritCircuit})`,
            detail: `Eletroduto em ${normGauge} — ${culpritCircuit} exige mín. ${requiredGaugeLabel}`,
            targets: [{ id: c.id, kind: 'conduit' }],
          });
        }
      }

      const fill = computeConduitFill(c);
      if (fill.isOverfilled) {
        issues.push({
          id: `fill_${si}_${c.id}`,
          kind: 'conduit-overfilled',
          severity: 'warning',
          title: `${floorPrefix}Eletroduto acima de ${fill.maxFillPercent}% (${c.circuit || 'trecho'})`,
          detail: `Ocupação ${Math.round(fill.fillPercent)}% em Ø ${c.diameterMm || 20} mm — sug. Ø ${fill.recommendedDiameterMm} mm`,
          targets: [{ id: c.id, kind: 'conduit' }],
        });
      }
    }

    // 3. Unconnected electrical points (only when floor has routed conduits)
    if (slice.conduits.length > 0) {
      const connectedIds = new Set<string>();
      for (const c of slice.conduits) {
        if (c.startSymbolId) connectedIds.add(c.startSymbolId);
        if (c.endSymbolId) connectedIds.add(c.endSymbolId);
      }

      const unconnected: SelectionRef[] = [];
      for (const s of slice.symbols) {
        if (!isConnectablePointSymbol(s)) continue;
        if (connectedIds.has(s.id)) continue;

        const isNearEndpoint = slice.conduits.some(
          (c) =>
            Math.hypot(s.x - c.x1, s.y - c.y1) <= ENDPOINT_SNAP_TOLERANCE_PX ||
            Math.hypot(s.x - c.x2, s.y - c.y2) <= ENDPOINT_SNAP_TOLERANCE_PX
        );
        if (!isNearEndpoint) {
          unconnected.push({ id: s.id, kind: 'symbol' });
        }
      }

      if (unconnected.length > 0) {
        issues.push({
          id: `unconnected_${si}`,
          kind: 'unconnected-point',
          severity: 'warning',
          title: `${floorPrefix}${unconnected.length} ${unconnected.length === 1 ? 'ponto sem eletroduto' : 'pontos sem eletroduto'}`,
          detail: 'Clique para selecionar pontos desconectados na planta',
          targets: unconnected,
        });
      }
    }
  }

  // 4. Circuit-level NBR 5410 protection checks (DR in wet areas & shared TUE > 10A)
  for (const [ck, c] of Object.entries(circuits)) {
    const circuitSymbols: SelectionRef[] = [];
    for (const slice of slices) {
      for (const s of slice.symbols) {
        const sCircuit = String(s.circuit || '').trim();
        if (sCircuit === ck && ((Number(s.power) || 0) > 0 || isLoadSymbolType(s.type))) {
          circuitSymbols.push({ id: s.id, kind: 'symbol' });
        }
      }
    }

    if (c.hasSharedHighPowerTue) {
      issues.push({
        id: `tue_shared_${ck}`,
        kind: 'shared-tue-over-10a',
        severity: 'error',
        title: `Carga acima de 10 A compartilhada (${ck})`,
        detail: 'NBR 5410 exige circuito independente para equipamentos acima de 10 A',
        targets: circuitSymbols,
      });
    }

    if (c.requiresDr && !c.drProtected) {
      issues.push({
        id: `dr_missing_${ck}`,
        kind: 'missing-dr-wet-area',
        severity: 'warning',
        title: `Circuito ${ck} em área molhada sem DR`,
        detail: 'NBR 5410 exige proteção IDR (30 mA) — ative DR nas propriedades do circuito',
        targets: circuitSymbols,
      });
    }

    if (c.voltageDropExceedsLimit) {
      const currentMm2 = parseGaugeMm2(c.suggestedGauge) || 2.5;
      const nextGauge = recommendGaugeForVoltageDrop(
        c.currentAmps,
        c.voltage,
        c.estimatedDistanceMeters,
        currentMm2,
        c.poles === 3
      );
      issues.push({
        id: `vd_exceed_${ck}`,
        kind: 'voltage-drop-exceeded',
        severity: 'warning',
        title: `Queda de tensão acima de 4% (${ck})`,
        detail: `ΔV ${c.voltageDropPercent.toFixed(1).replace('.', ',')}% em ~${c.estimatedDistanceMeters.toFixed(1).replace('.', ',')} m com ${c.suggestedGauge} — sug. ${nextGauge}`,
        targets: circuitSymbols,
      });
    }
  }

  return issues;
}

const PANEL_SYMBOL_TYPES = new Set(['qdc', 'qdc_aparente', 'qglf_embutido', 'qglf_aparente']);

function computeCircuitGroupingAndDistance(
  slices: Array<{ symbols: SymbolItem[]; conduits: ConduitItem[] }>,
  circuitKeys: string[],
  ceilingHeightMeters: number
): Record<string, { maxGroupedCircuits: number; estimatedDistanceMeters: number }> {
  const result: Record<string, { maxGroupedCircuits: number; estimatedDistanceMeters: number }> = {};
  for (const ck of circuitKeys) {
    result[ck] = { maxGroupedCircuits: 1, estimatedDistanceMeters: 0 };
  }

  for (const slice of slices) {
    const symbolById = new Map(slice.symbols.map((s) => [s.id, s]));

    // 1. Grouping count per circuit from compound conduit circuit labels (e.g. "C1/C2/C3")
    const routedLenByCircuit: Record<string, number> = {};
    for (const c of slice.conduits) {
      const tokens = Array.from(new Set(parseCircuitTokens(c.circuit)));
      const horizM =
        getQuadraticBezierLength(c.x1, c.y1, c.cx, c.cy, c.x2, c.y2) / PIXELS_PER_METER;
      const vertM = computeConduitVerticalMeters(c, slice.symbols, ceilingHeightMeters, symbolById);
      const runM = horizM + vertM;

      for (const tok of tokens) {
        if (result[tok]) {
          result[tok].maxGroupedCircuits = Math.max(result[tok].maxGroupedCircuits, tokens.length);
          routedLenByCircuit[tok] = (routedLenByCircuit[tok] || 0) + runM;
        }
      }
    }

    // 2. Build conduit graph & run Dijkstra from QDC panel nodes
    const panels = slice.symbols.filter((s) => PANEL_SYMBOL_TYPES.has(s.type));
    if (panels.length > 0 && slice.conduits.length > 0) {
      interface GraphNode {
        id: number;
        x: number;
        y: number;
        symbolIds: Set<string>;
      }
      const nodes: GraphNode[] = [];
      const adj = new Map<number, Array<{ to: number; weight: number }>>();

      const findOrCreateNode = (x: number, y: number, symId?: string): number => {
        for (const n of nodes) {
          if (symId && n.symbolIds.has(symId)) return n.id;
          if (Math.hypot(n.x - x, n.y - y) <= ENDPOINT_SNAP_TOLERANCE_PX) {
            if (symId) n.symbolIds.add(symId);
            return n.id;
          }
        }
        const id = nodes.length;
        const symbolIds = new Set<string>();
        if (symId) symbolIds.add(symId);
        nodes.push({ id, x, y, symbolIds });
        adj.set(id, []);
        return id;
      };

      // Pre-register panel and load symbols as anchor points
      const panelNodeIds = panels.map((p) => findOrCreateNode(p.x, p.y, p.id));
      for (const s of slice.symbols) {
        if ((Number(s.power) || 0) > 0 && s.circuit) {
          findOrCreateNode(s.x, s.y, s.id);
        }
      }

      for (const c of slice.conduits) {
        const u = findOrCreateNode(c.x1, c.y1, c.startSymbolId);
        const v = findOrCreateNode(c.x2, c.y2, c.endSymbolId);
        const horizM =
          getQuadraticBezierLength(c.x1, c.y1, c.cx, c.cy, c.x2, c.y2) / PIXELS_PER_METER;
        const vertM = computeConduitVerticalMeters(c, slice.symbols, ceilingHeightMeters, symbolById);
        const w = Math.max(0.1, horizM + vertM);
        adj.get(u)?.push({ to: v, weight: w });
        adj.get(v)?.push({ to: u, weight: w });
      }

      // Dijkstra from all panel nodes
      const dist = new Array<number>(nodes.length).fill(Infinity);
      const visited = new Array<boolean>(nodes.length).fill(false);
      for (const pid of panelNodeIds) dist[pid] = 0;

      for (let step = 0; step < nodes.length; step++) {
        let u = -1;
        let best = Infinity;
        for (let i = 0; i < nodes.length; i++) {
          if (!visited[i] && dist[i] < best) {
            best = dist[i];
            u = i;
          }
        }
        if (u === -1 || !Number.isFinite(best)) break;
        visited[u] = true;
        for (const edge of adj.get(u) || []) {
          const nd = best + edge.weight;
          if (nd < dist[edge.to]) dist[edge.to] = nd;
        }
      }

      for (const s of slice.symbols) {
        const sCircuit = String(s.circuit || '').trim();
        if (!sCircuit || !result[sCircuit] || ((Number(s.power) || 0) <= 0 && !isLoadSymbolType(s.type))) {
          continue;
        }
        const node = nodes.find(
          (n) => n.symbolIds.has(s.id) || Math.hypot(n.x - s.x, n.y - s.y) <= ENDPOINT_SNAP_TOLERANCE_PX
        );
        if (node && Number.isFinite(dist[node.id]) && dist[node.id] > 0) {
          result[sCircuit].estimatedDistanceMeters = Math.max(
            result[sCircuit].estimatedDistanceMeters,
            dist[node.id]
          );
        }
      }
    }

    // 3. Fallback when not graph-connected to a QDC: use routed conduit length or Manhattan distance from QDC
    for (const ck of circuitKeys) {
      if (result[ck].estimatedDistanceMeters > 0) continue;
      if (routedLenByCircuit[ck] && routedLenByCircuit[ck] > 0) {
        result[ck].estimatedDistanceMeters = routedLenByCircuit[ck];
      } else if (panels.length > 0) {
        const panel = panels[0];
        let maxManhattan = 0;
        for (const s of slice.symbols) {
          const sCircuit = String(s.circuit || '').trim();
          if (sCircuit !== ck || ((Number(s.power) || 0) <= 0 && !isLoadSymbolType(s.type))) {
            continue;
          }
          const m = (Math.abs(s.x - panel.x) + Math.abs(s.y - panel.y)) / PIXELS_PER_METER;
          if (m > maxManhattan) maxManhattan = m;
        }
        result[ck].estimatedDistanceMeters = Math.max(
          result[ck].estimatedDistanceMeters,
          maxManhattan
        );
      }
    }
  }

  return result;
}

export function getDefaultPowerFactorForSymbol(type: string): number {
  if (type.startsWith('light_') || type === 'outlet_tue') return 1.0;
  if (type === 'ac_point' || type === 'motor') return 0.85;
  return 0.8; // NBR 5410 standard FP for TUGs
}

export function computeAutoDemandFactor(totalVA: number): number {
  if (totalVA <= 0) return 1.0;
  if (totalVA <= 2000) return 0.85;
  if (totalVA <= 5000) return 0.75;
  if (totalVA <= 8000) return 0.65;
  if (totalVA <= 12000) return 0.58;
  return 0.5;
}

export function getAllowedPhasesForSystem(supplySystem: SupplySystem): CircuitPhaseAssignment[] {
  if (supplySystem === 'mono') return ['R'];
  if (supplySystem === 'bi') return ['R', 'S', 'RS'];
  return ['R', 'S', 'T', 'RS', 'RT', 'ST', 'RST'];
}

function normalizePhaseForSystem(
  requested: CircuitPhaseAssignment | undefined,
  supplySystem: SupplySystem
): CircuitPhaseAssignment | null {
  if (!requested) return null;
  const allowed = getAllowedPhasesForSystem(supplySystem);
  return allowed.includes(requested) ? requested : null;
}

function sizeMainBreakerAndFeeder(designCurrentAmps: number): {
  mainBreakerAmps: number;
  feederGauge: string;
} {
  if (designCurrentAmps <= 32) return { mainBreakerAmps: 32, feederGauge: '6,0mm²' };
  if (designCurrentAmps <= 40) return { mainBreakerAmps: 40, feederGauge: '6,0mm²' };
  if (designCurrentAmps <= 50) return { mainBreakerAmps: 50, feederGauge: '10,0mm²' };
  if (designCurrentAmps <= 63) return { mainBreakerAmps: 63, feederGauge: '16,0mm²' };
  if (designCurrentAmps <= 70) return { mainBreakerAmps: 70, feederGauge: '16,0mm²' };
  if (designCurrentAmps <= 80) return { mainBreakerAmps: 80, feederGauge: '25,0mm²' };
  if (designCurrentAmps <= 100) return { mainBreakerAmps: 100, feederGauge: '25,0mm²' };
  return { mainBreakerAmps: 125, feederGauge: '35,0mm²' };
}

export type ScheduleScope = 'active' | 'all';

export function computeScheduleAndBom(
  doc: ProjectDocument,
  scope: ScheduleScope = 'active'
): ProjectSchedule {
  let totalVA = 0;
  let totalWatts = 0;
  let lights = 0;
  let outlets = 0;
  const rawCircuits: Record<
    string,
    {
      points: number;
      va: number;
      watts: number;
      hasNonLighting: boolean;
      hasMotorOrAc: boolean;
      hasWetAreaPoint: boolean;
      maxSinglePointVA: number;
    }
  > = {};
  const bom: Record<string, number> = {};
  const bomByRoomMap: Record<string, Record<string, number>> = {};

  const floors = getProjectFloors(doc);
  const isConsolidatedMultiFloor = scope === 'all' && floors.length > 1;
  const sourceSlices = isConsolidatedMultiFloor
    ? floors.map((f) => ({
        prefix: `${f.name.trim().toUpperCase()} — `,
        symbols: f.symbols,
        conduits: f.conduits,
        texts: f.texts,
      }))
    : [
        {
          prefix: '',
          symbols: doc.symbols,
          conduits: doc.conduits,
          texts: doc.texts,
        },
      ];

  const roomLoadTotals: Record<string, { lightingVA: number; tugCount: number }> = {};

  for (const slice of sourceSlices) {
    for (const t of slice.texts) {
      const baseRoom = String(t.label || 'AMBIENTE').trim().toUpperCase();
      const roomName = baseRoom ? `${slice.prefix}${baseRoom}` : '';
      if (roomName && !bomByRoomMap[roomName]) {
        bomByRoomMap[roomName] = {};
      }
    }

    for (const s of slice.symbols) {
      const meta = SYMBOL_CATALOG[s.type];
      if (!meta) continue;

      const baseRoom = getSymbolRoomName(s, slice.texts);
      const roomName = `${slice.prefix}${baseRoom}`;
      const bomLabel = getBomItemLabel(s);
      if (bomLabel) {
        bom[bomLabel] = (bom[bomLabel] || 0) + 1;
        if (!bomByRoomMap[roomName]) bomByRoomMap[roomName] = {};
        bomByRoomMap[roomName][bomLabel] = (bomByRoomMap[roomName][bomLabel] || 0) + 1;
      }

      const power = Number(s.power) || 0;
      const symbolFp = getDefaultPowerFactorForSymbol(s.type);
      const symbolWatts = power * symbolFp;
      totalVA += power;
      totalWatts += symbolWatts;
      const isLight = s.type.startsWith('light_');
      const isTug =
        (isOutletSymbol(s.type) && s.type !== 'outlet_tue') || s.type === 'switch_outlet';

      if (!roomLoadTotals[roomName]) {
        roomLoadTotals[roomName] = { lightingVA: 0, tugCount: 0 };
      }
      if (isLight) {
        lights++;
        roomLoadTotals[roomName].lightingVA += power;
      }
      if (isTug) {
        roomLoadTotals[roomName].tugCount += 1;
      }
      if (isOutletSymbol(s.type) || s.type === 'switch_outlet' || s.type === 'ac_point') outlets++;
      const circuitKey = String(s.circuit || '').trim();
      if (circuitKey && (power > 0 || isLoadSymbolType(s.type))) {
        if (!rawCircuits[circuitKey]) {
          rawCircuits[circuitKey] = {
            points: 0,
            va: 0,
            watts: 0,
            hasNonLighting: false,
            hasMotorOrAc: false,
            hasWetAreaPoint: false,
            maxSinglePointVA: 0,
          };
        }
        const rc = rawCircuits[circuitKey];
        rc.points += 1;
        rc.va += power;
        rc.watts += symbolWatts;
        if (!isLight) rc.hasNonLighting = true;
        if (s.type === 'ac_point' || s.type === 'motor') rc.hasMotorOrAc = true;
        if (!isLight && isWetAreaRoom(baseRoom)) rc.hasWetAreaPoint = true;
        if (power > rc.maxSinglePointVA) rc.maxSinglePointVA = power;
      }
    }
  }

  const defaultVoltage: CircuitVoltage = doc.defaultVoltage === 220 ? 220 : 127;
  const ceilingHeightMeters =
    typeof doc.ceilingHeightMeters === 'number' && Number.isFinite(doc.ceilingHeightMeters)
      ? Math.max(2, Math.min(6, doc.ceilingHeightMeters))
      : DEFAULT_CEILING_HEIGHT_METERS;
  const cableMarginPercent =
    typeof doc.cableMarginPercent === 'number' && Number.isFinite(doc.cableMarginPercent)
      ? Math.max(0, Math.min(50, doc.cableMarginPercent))
      : DEFAULT_CABLE_MARGIN_PERCENT;
  const marginFactor = 1 + cableMarginPercent / 100;

  const supplySystem: SupplySystem =
    doc.supplySystem === 'mono' || doc.supplySystem === 'tri' ? doc.supplySystem : 'bi';
  const activePhaseNames: Array<'R' | 'S' | 'T'> =
    supplySystem === 'mono' ? ['R'] : supplySystem === 'bi' ? ['R', 'S'] : ['R', 'S', 'T'];

  const circuitMetrics = computeCircuitGroupingAndDistance(
    sourceSlices,
    Object.keys(rawCircuits),
    ceilingHeightMeters
  );

  const circuits: Record<string, CircuitSummary> = {};
  const phaseRunningVA: Record<'R' | 'S' | 'T', number> = { R: 0, S: 0, T: 0 };

  // Process circuits sorted by descending VA so automatic phase balancing distributes heavy loads evenly
  const circuitEntriesSorted = Object.entries(rawCircuits).sort(
    (a, b) => b[1].va - a[1].va || a[0].localeCompare(b[0])
  );

  // First account for circuits with explicit manual phase assignments
  const resolvedPhases: Record<string, CircuitPhaseAssignment> = {};
  for (const [key, entry] of circuitEntriesSorted) {
    const manualPhase = normalizePhaseForSystem(doc.circuitMeta?.[key]?.phase, supplySystem);
    if (manualPhase) {
      resolvedPhases[key] = manualPhase;
      const letters = manualPhase.split('') as Array<'R' | 'S' | 'T'>;
      const share = entry.va / letters.length;
      for (const ph of letters) phaseRunningVA[ph] += share;
    }
  }

  for (const [key, entry] of circuitEntriesSorted) {
    const override = doc.circuitVoltages?.[key];
    const voltage: CircuitVoltage = override === 127 || override === 220 ? override : defaultVoltage;
    const isLightingOnly = !entry.hasNonLighting;
    const metrics = circuitMetrics[key] || { maxGroupedCircuits: 1, estimatedDistanceMeters: 0 };
    const groupingFactor = getGroupingCorrectionFactor(metrics.maxGroupedCircuits);
    const sizing = computeCircuitSizing(
      entry.va,
      voltage,
      entry.points,
      isLightingOnly,
      groupingFactor
    );
    const meta = doc.circuitMeta?.[key];
    const defaultCurve: BreakerCurve = entry.hasMotorOrAc ? 'C' : 'B';
    const curve: BreakerCurve = meta?.curve === 'B' || meta?.curve === 'C' ? meta.curve : defaultCurve;
    const defaultPoles: BreakerPoles = voltage === 220 ? 2 : 1;
    const poles: BreakerPoles =
      meta?.poles === 1 || meta?.poles === 2 || meta?.poles === 3 ? meta.poles : defaultPoles;
    const drProtected = Boolean(meta?.drProtected);
    const requiresDr = entry.hasWetAreaPoint;
    const hasSharedHighPowerTue = entry.points > 1 && entry.maxSinglePointVA / voltage > 10;
    const gaugeMm2 = parseGaugeMm2(sizing.suggestedGauge) || 2.5;
    const voltageDropPercent = computeVoltageDropPercent(
      sizing.currentAmps,
      voltage,
      metrics.estimatedDistanceMeters,
      gaugeMm2,
      poles === 3
    );
    const voltageDropExceedsLimit = voltageDropPercent > 4.0;

    const computedFp = entry.va > 0 ? Math.round((entry.watts / entry.va) * 100) / 100 : 1.0;
    const powerFactor =
      typeof meta?.powerFactor === 'number' &&
      Number.isFinite(meta.powerFactor) &&
      meta.powerFactor >= 0.5 &&
      meta.powerFactor <= 1
        ? meta.powerFactor
        : computedFp;
    const watts = Math.round(entry.va * powerFactor);

    let phase: CircuitPhaseAssignment = resolvedPhases[key];
    if (!phase) {
      if (supplySystem === 'mono') {
        phase = 'R';
      } else if (poles === 3 && supplySystem === 'tri') {
        phase = 'RST';
      } else if (voltage === 220) {
        if (supplySystem === 'bi') {
          phase = 'RS';
        } else {
          // Pick the pair of phases with lowest combined load
          const pairs: Array<CircuitPhaseAssignment> = ['RS', 'RT', 'ST'];
          phase = pairs.reduce((best, cand) => {
            const bestSum = phaseRunningVA[best[0] as 'R' | 'S' | 'T'] + phaseRunningVA[best[1] as 'R' | 'S' | 'T'];
            const candSum = phaseRunningVA[cand[0] as 'R' | 'S' | 'T'] + phaseRunningVA[cand[1] as 'R' | 'S' | 'T'];
            return candSum < bestSum ? cand : best;
          }, 'RS');
        }
      } else {
        // Single-phase 127V circuit -> pick least-loaded active phase
        phase = activePhaseNames.reduce(
          (best, cand) => (phaseRunningVA[cand] < phaseRunningVA[best] ? cand : best),
          activePhaseNames[0]
        );
      }

      const letters = phase.split('') as Array<'R' | 'S' | 'T'>;
      const share = entry.va / letters.length;
      for (const ph of letters) phaseRunningVA[ph] += share;
    }

    circuits[key] = {
      points: entry.points,
      va: entry.va,
      watts,
      powerFactor,
      voltage,
      isLightingOnly,
      description: meta?.description?.trim() || '',
      curve,
      poles,
      drProtected,
      requiresDr,
      hasSharedHighPowerTue,
      phase,
      groupingFactor,
      maxGroupedCircuits: metrics.maxGroupedCircuits,
      estimatedDistanceMeters: metrics.estimatedDistanceMeters,
      voltageDropPercent,
      voltageDropExceedsLimit,
      ...sizing,
    };
  }

  // Recompute total active watts honoring any per-circuit FP override
  const circuitWattsTotal = Object.values(circuits).reduce((acc, c) => acc + c.watts, 0);
  const roundedTotalWatts = circuitWattsTotal > 0 ? circuitWattsTotal : Math.round(totalWatts);

  const isAutoDemandFactor = !(
    typeof doc.demandFactor === 'number' &&
    Number.isFinite(doc.demandFactor) &&
    doc.demandFactor >= 0.3 &&
    doc.demandFactor <= 1
  );
  const demandFactor = isAutoDemandFactor
    ? computeAutoDemandFactor(totalVA)
    : Math.round((doc.demandFactor as number) * 100) / 100;
  const demandedVA = Math.round(totalVA * demandFactor);
  const demandedWatts = Math.round(roundedTotalWatts * demandFactor);

  // Build phase balance summary
  const phaseMap: Record<'R' | 'S' | 'T', { va: number; watts: number }> = {
    R: { va: 0, watts: 0 },
    S: { va: 0, watts: 0 },
    T: { va: 0, watts: 0 },
  };
  for (const c of Object.values(circuits)) {
    const letters = c.phase.split('') as Array<'R' | 'S' | 'T'>;
    const vaShare = c.va / letters.length;
    const wShare = c.watts / letters.length;
    for (const ph of letters) {
      phaseMap[ph].va += vaShare;
      phaseMap[ph].watts += wShare;
    }
  }

  const phaseNominalVoltage = supplySystem === 'mono' ? defaultVoltage : 127;
  const phases: PhaseLoadEntry[] = activePhaseNames.map((ph) => ({
    phase: ph,
    va: Math.round(phaseMap[ph].va),
    watts: Math.round(phaseMap[ph].watts),
    currentAmps: phaseMap[ph].va / phaseNominalVoltage,
  }));

  const maxPhaseVA = phases.reduce((m, p) => Math.max(m, p.va), 0);
  const minPhaseVA = phases.reduce((m, p) => Math.min(m, p.va), Infinity);
  const avgPhaseVA = phases.length > 0 ? phases.reduce((s, p) => s + p.va, 0) / phases.length : 0;
  const imbalancePercent =
    phases.length > 1 && avgPhaseVA > 0
      ? Math.round(((maxPhaseVA - minPhaseVA) / avgPhaseVA) * 100)
      : 0;

  const maxPhaseDemandedCurrent = (maxPhaseVA * demandFactor) / phaseNominalVoltage;
  const systemDemandedCurrent =
    supplySystem === 'mono'
      ? demandedVA / defaultVoltage
      : supplySystem === 'bi'
        ? demandedVA / 220
        : demandedVA / (Math.sqrt(3) * 220);
  const designCurrentAmps = Math.max(systemDemandedCurrent, maxPhaseDemandedCurrent);
  const { mainBreakerAmps, feederGauge } = sizeMainBreakerAndFeeder(designCurrentAmps);
  const mainBreakerPoles: 1 | 2 | 3 =
    supplySystem === 'mono' ? 1 : supplySystem === 'bi' ? 2 : 3;

  const mainSupply: MainSupplySummary = {
    supplySystem,
    demandFactor,
    isAutoDemandFactor,
    demandedVA,
    demandedWatts,
    designCurrentAmps,
    mainBreakerAmps,
    mainBreakerPoles,
    feederGauge,
    phases,
    imbalancePercent,
  };

  let conduitHorizontalMeters = 0;
  let conduitVerticalMeters = 0;
  const cableMap: Record<string, CableSummaryEntry> = {};
  const conduitSpecMap: Record<string, ConduitSummaryEntry> = {};
  const overfilledConduitIds: string[] = [];

  for (const slice of sourceSlices) {
    const symbolById = new Map(slice.symbols.map((s) => [s.id, s]));
    for (const c of slice.conduits) {
      const horizM =
        getQuadraticBezierLength(c.x1, c.y1, c.cx, c.cy, c.x2, c.y2) / PIXELS_PER_METER;
      const vertM = computeConduitVerticalMeters(c, slice.symbols, ceilingHeightMeters, symbolById);
      const effectiveLenM = (horizM + vertM) * marginFactor;

      conduitHorizontalMeters += horizM;
      conduitVerticalMeters += vertM;

      const mat: ConduitMaterial = c.material === 'rigid' ? 'rigid' : 'corrugated';
      const diam: ConduitDiameterMm = c.diameterMm === 25 || c.diameterMm === 32 ? c.diameterMm : 20;
      const specKey = `${mat}_${diam}`;
      if (!conduitSpecMap[specKey]) {
        conduitSpecMap[specKey] = { material: mat, diameterMm: diam, meters: 0 };
      }
      conduitSpecMap[specKey].meters += effectiveLenM;

      if (computeConduitFill(c).isOverfilled) {
        overfilledConduitIds.push(c.id);
      }

      const phase = Math.max(0, Number(c.wires?.phase) || 0);
      const neutral = Math.max(0, Number(c.wires?.neutral) || 0);
      const ground = Math.max(0, Number(c.wires?.ground) || 0);
      const returnW = Math.max(0, Number(c.wires?.returnW) || 0);
      const totalWires = phase + neutral + ground + returnW;
      if (totalWires === 0) continue;

      const gauge = (String(c.gauge || '2,5mm²').trim() || '2,5mm²').replace('.', ',');
      if (!cableMap[gauge]) {
        cableMap[gauge] = {
          gauge,
          phaseMeters: 0,
          neutralMeters: 0,
          groundMeters: 0,
          returnMeters: 0,
          totalMeters: 0,
        };
      }
      const entry = cableMap[gauge];
      entry.phaseMeters += effectiveLenM * phase;
      entry.neutralMeters += effectiveLenM * neutral;
      entry.groundMeters += effectiveLenM * ground;
      entry.returnMeters += effectiveLenM * returnW;
      entry.totalMeters += effectiveLenM * totalWires;
    }
  }

  const rawConduitTotal = conduitHorizontalMeters + conduitVerticalMeters;
  const conduitMarginMeters = rawConduitTotal * (cableMarginPercent / 100);
  const conduitMeters = rawConduitTotal + conduitMarginMeters;

  const parseGaugeNum = (g: string) => parseFloat(g.replace(',', '.')) || 999;
  const cables = Object.values(cableMap).sort(
    (a, b) => parseGaugeNum(a.gauge) - parseGaugeNum(b.gauge) || a.gauge.localeCompare(b.gauge)
  );
  const conduitBreakdown = Object.values(conduitSpecMap).sort(
    (a, b) => a.material.localeCompare(b.material) || a.diameterMm - b.diameterMm
  );

  const seenRooms = new Set<string>();
  const roomCompliance: RoomNbrCompliance[] = [];
  for (const slice of sourceSlices) {
    for (const t of slice.texts) {
      const baseRoom = String(t.label || 'AMBIENTE').trim().toUpperCase();
      const roomName = baseRoom ? `${slice.prefix}${baseRoom}` : '';
      const hasExactPolygon = Array.isArray(t.polygon) && t.polygon.length >= 3;
      const polyArea = hasExactPolygon ? computePolygonAreaM2(t.polygon!) : null;
      const areaM2 =
        polyArea && polyArea > 0 ? Math.round(polyArea * 100) / 100 : parseRoomAreaM2(t.area);
      if (!roomName || areaM2 === null || seenRooms.has(roomName)) continue;
      seenRooms.add(roomName);

      const polyPerim = hasExactPolygon ? computePolygonPerimeterM(t.polygon!) : null;
      const perimeterMeters =
        polyPerim && polyPerim > 0
          ? Math.round(polyPerim * 100) / 100
          : t.perimeterMeters && t.perimeterMeters > 0
            ? t.perimeterMeters
            : Math.round(4 * Math.sqrt(areaM2) * 100) / 100;

      const { requiredLightingVA, requiredTugCount } = computeRoomNbrMinimums(
        baseRoom,
        areaM2,
        perimeterMeters
      );
      const installed = roomLoadTotals[roomName] || { lightingVA: 0, tugCount: 0 };
      const lightingOk = installed.lightingVA >= requiredLightingVA;
      const tugOk = installed.tugCount >= requiredTugCount;
      roomCompliance.push({
        room: roomName,
        areaM2,
        perimeterMeters,
        hasExactPolygon,
        installedLightingVA: installed.lightingVA,
        requiredLightingVA,
        installedTugCount: installed.tugCount,
        requiredTugCount,
        lightingOk,
        tugOk,
        isCompliant: lightingOk && tugOk,
      });
    }
  }

  const auditIssues = computeElectricalAudit(sourceSlices, circuits);

  return {
    totalVA,
    totalWatts: roundedTotalWatts,
    lights,
    outlets,
    conduitHorizontalMeters,
    conduitVerticalMeters,
    conduitMarginMeters,
    conduitMeters,
    ceilingHeightMeters,
    cableMarginPercent,
    mainSupply,
    circuits,
    cables,
    conduitBreakdown,
    overfilledConduitIds,
    auditIssues,
    roomCompliance,
    bom,
    bomByRoomMap,
  };
}

export interface ConduitWireSuggestion {
  wires: ConduitWires;
  gauge: string;
  circuit: string;
  reason: string;
}

function isPureSwitchSymbol(s: SymbolItem | null): boolean {
  if (!s) return false;
  return (
    (s.type.startsWith('switch_') && s.type !== 'switch_outlet') ||
    s.type === 'dimmer' ||
    s.type === 'push_minuteria' ||
    s.type === 'push_bell'
  );
}

export function suggestConduitWires(
  conduit: ConduitItem,
  doc: ProjectDocument
): ConduitWireSuggestion {
  const symbolById = new Map(doc.symbols.map((s) => [s.id, s]));
  const startSym = resolveConduitEndpointSymbol(
    conduit.x1,
    conduit.y1,
    conduit.startSymbolId,
    symbolById,
    doc.symbols
  );
  const endSym = resolveConduitEndpointSymbol(
    conduit.x2,
    conduit.y2,
    conduit.endSymbolId,
    symbolById,
    doc.symbols
  );
  const schedule = computeScheduleAndBom(doc, 'active');

  let tokens = Array.from(new Set(parseCircuitTokens(conduit.circuit)));
  if (tokens.length === 0) {
    const inferred = [startSym?.circuit, endSym?.circuit]
      .map((c) => String(c || '').trim())
      .filter((c) => c && !['QDC', 'QGLF', 'MED'].includes(c.toUpperCase()));
    tokens = Array.from(new Set(inferred));
  }
  const resolvedCircuit = conduit.circuit.trim() || tokens.join('/') || 'C1';
  const defaultVoltage: CircuitVoltage = doc.defaultVoltage === 220 ? 220 : 127;

  // Pick largest required gauge among referenced circuits
  const pickGauge = (fallback: string): string => {
    let maxMm2 = 0;
    let bestGauge = fallback;
    for (const tk of tokens) {
      const c = schedule.circuits[tk];
      if (!c) continue;
      const mm2 = parseGaugeMm2(c.suggestedGauge);
      if (mm2 > maxMm2) {
        maxMm2 = mm2;
        bestGauge = c.suggestedGauge;
      }
    }
    return bestGauge;
  };

  // Case 1: Single-circuit branch going to a pure switch (descida de interruptor)
  const switchSym = isPureSwitchSymbol(startSym)
    ? startSym
    : isPureSwitchSymbol(endSym)
      ? endSym
      : null;
  const otherSym = switchSym === startSym ? endSym : startSym;

  if (switchSym && tokens.length <= 1 && !isOutletSymbol(otherSym?.type || '')) {
    const sections = Array.isArray(switchSym.sections) && switchSym.sections.length > 0
      ? switchSym.sections
      : null;
    if (switchSym.type === 'switch_inter') {
      return {
        wires: { phase: 0, neutral: 0, ground: 0, returnW: 4 },
        gauge: pickGauge('1,5mm²'),
        circuit: resolvedCircuit,
        reason: 'Interruptor intermediário (4 retornos)',
      };
    }
    if (switchSym.type === 'switch_bipolar') {
      return {
        wires: { phase: 2, neutral: 0, ground: 0, returnW: 2 },
        gauge: pickGauge('1,5mm²'),
        circuit: resolvedCircuit,
        reason: 'Interruptor bipolar (2 fases + 2 retornos)',
      };
    }
    if (switchSym.type === 'switch_parallel' && (!sections || sections.length === 1)) {
      return {
        wires: { phase: 1, neutral: 0, ground: 0, returnW: 2 },
        gauge: pickGauge('1,5mm²'),
        circuit: resolvedCircuit,
        reason: 'Interruptor paralelo (1 fase + 2 retornos)',
      };
    }
    const sectionCount = sections
      ? sections.reduce((acc, sec) => acc + (sec === 'parallel' ? 2 : sec === 'inter' ? 4 : 1), 0)
      : switchSym.type === 'switch_double'
        ? 2
        : switchSym.type === 'switch_triple'
          ? 3
          : 1;
    return {
      wires: { phase: 1, neutral: 0, ground: 0, returnW: Math.max(1, sectionCount) },
      gauge: pickGauge('1,5mm²'),
      circuit: resolvedCircuit,
      reason: `Descida de interruptor (1 fase + ${Math.max(1, sectionCount)} ${sectionCount > 1 ? 'retornos' : 'retorno'})`,
    };
  }

  // Case 2: Switch + Outlet combo endpoint
  const comboSym =
    startSym?.type === 'switch_outlet'
      ? startSym
      : endSym?.type === 'switch_outlet'
        ? endSym
        : null;
  if (comboSym && tokens.length <= 1) {
    const sectionsCount = Array.isArray(comboSym.sections) && comboSym.sections.length > 0
      ? comboSym.sections.length
      : 1;
    const tk = tokens[0];
    const voltage = (tk && (schedule.circuits[tk]?.voltage ?? doc.circuitVoltages?.[tk])) || defaultVoltage;
    const is2P = voltage === 220 && (tk ? (schedule.circuits[tk]?.poles ?? 2) === 2 : true);
    return {
      wires: {
        phase: is2P ? 2 : 1,
        neutral: is2P ? 0 : 1,
        ground: 1,
        returnW: Math.max(1, sectionsCount),
      },
      gauge: pickGauge('2,5mm²'),
      circuit: resolvedCircuit,
      reason: 'Conjunto interruptor + tomada',
    };
  }

  // Case 3: General power / lighting / multi-circuit conduit
  const effectiveTokens = tokens.length > 0 ? tokens : ['C1'];
  let phase = 0;
  let neutral = 0;
  let needsGround = false;
  let returnW = 0;

  for (const tk of effectiveTokens) {
    const summary = schedule.circuits[tk];
    const voltage: CircuitVoltage =
      summary?.voltage ?? doc.circuitVoltages?.[tk] ?? defaultVoltage;
    const poles = summary?.poles ?? (voltage === 220 ? 2 : 1);

    if (poles === 3) {
      phase += 3;
      neutral += 1;
      needsGround = true;
    } else if (voltage === 220 && poles === 2) {
      phase += 2;
      needsGround = true;
    } else {
      phase += 1;
      neutral += 1;
      needsGround = true;
    }

    const bothLights =
      Boolean(startSym?.type.startsWith('light_')) && Boolean(endSym?.type.startsWith('light_'));
    if (bothLights && (summary?.isLightingOnly ?? true)) {
      returnW += 1;
    }
  }

  const allLighting =
    effectiveTokens.every((tk) => schedule.circuits[tk]?.isLightingOnly) &&
    effectiveTokens.some((tk) => Boolean(schedule.circuits[tk]));

  return {
    wires: {
      phase,
      neutral,
      ground: needsGround ? 1 : 0,
      returnW,
    },
    gauge: pickGauge(allLighting ? '1,5mm²' : '2,5mm²'),
    circuit: resolvedCircuit,
    reason:
      effectiveTokens.length > 1
        ? `${effectiveTokens.length} circuitos (${effectiveTokens.join('/')}) com terra compartilhado`
        : allLighting
          ? 'Circuito de iluminação'
          : 'Circuito de força / tomadas',
  };
}
