import { PIXELS_PER_METER, UNASSIGNED_ROOM } from '../constants/editor';
import { SYMBOL_CATALOG } from '../constants/symbolCatalog';
import type {
  CableSummaryEntry,
  CircuitSummary,
  ProjectSchedule,
  RoomNbrCompliance,
} from '../types/editor';
import type { CircuitVoltage, ProjectDocument, RoomTextItem, SymbolItem } from '../types/project';
import { getProjectFloors } from './floors';
import { getQuadraticBezierLength } from './geometry';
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
  areaM2: number
): { requiredLightingVA: number; requiredTugCount: number } {
  const requiredLightingVA =
    areaM2 <= 6 ? 100 : 100 + Math.floor((areaM2 - 6) / 4) * 60;

  const estimatedPerimeter = 4 * Math.sqrt(areaM2);
  let requiredTugCount = 1;

  if (/banh|lavabo|\bwc\b/i.test(roomName)) {
    requiredTugCount = 1;
  } else if (/cozinh|copa|servi[cç]|lavand/i.test(roomName)) {
    requiredTugCount = Math.max(2, Math.ceil(estimatedPerimeter / 3.5));
  } else if (/varand|sacad|garag|hall|corredor|circula/i.test(roomName)) {
    requiredTugCount = 1;
  } else if (areaM2 > 6) {
    requiredTugCount = Math.max(1, Math.ceil(estimatedPerimeter / 5));
  }

  return { requiredLightingVA, requiredTugCount };
}

export function computeCircuitSizing(
  va: number,
  voltage: CircuitVoltage,
  points: number,
  isLightingOnly: boolean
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

export type ScheduleScope = 'active' | 'all';

export function computeScheduleAndBom(
  doc: ProjectDocument,
  scope: ScheduleScope = 'active'
): ProjectSchedule {
  let totalVA = 0;
  let lights = 0;
  let outlets = 0;
  const rawCircuits: Record<string, { points: number; va: number; hasNonLighting: boolean }> = {};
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
      totalVA += power;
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
      if (power > 0 && s.circuit) {
        if (!rawCircuits[s.circuit]) {
          rawCircuits[s.circuit] = { points: 0, va: 0, hasNonLighting: false };
        }
        rawCircuits[s.circuit].points += 1;
        rawCircuits[s.circuit].va += power;
        if (!isLight) rawCircuits[s.circuit].hasNonLighting = true;
      }
    }
  }

  const defaultVoltage: CircuitVoltage = doc.defaultVoltage === 220 ? 220 : 127;
  const circuits: Record<string, CircuitSummary> = {};
  for (const [key, entry] of Object.entries(rawCircuits)) {
    const override = doc.circuitVoltages?.[key];
    const voltage: CircuitVoltage = override === 127 || override === 220 ? override : defaultVoltage;
    const isLightingOnly = !entry.hasNonLighting;
    const sizing = computeCircuitSizing(entry.va, voltage, entry.points, isLightingOnly);
    circuits[key] = {
      points: entry.points,
      va: entry.va,
      voltage,
      isLightingOnly,
      ...sizing,
    };
  }

  let conduitMeters = 0;
  const cableMap: Record<string, CableSummaryEntry> = {};

  for (const slice of sourceSlices) {
    for (const c of slice.conduits) {
      const lenM =
        getQuadraticBezierLength(c.x1, c.y1, c.cx, c.cy, c.x2, c.y2) / PIXELS_PER_METER;
      conduitMeters += lenM;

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
      entry.phaseMeters += lenM * phase;
      entry.neutralMeters += lenM * neutral;
      entry.groundMeters += lenM * ground;
      entry.returnMeters += lenM * returnW;
      entry.totalMeters += lenM * totalWires;
    }
  }

  const parseGaugeNum = (g: string) => parseFloat(g.replace(',', '.')) || 999;
  const cables = Object.values(cableMap).sort(
    (a, b) => parseGaugeNum(a.gauge) - parseGaugeNum(b.gauge) || a.gauge.localeCompare(b.gauge)
  );

  const seenRooms = new Set<string>();
  const roomCompliance: RoomNbrCompliance[] = [];
  for (const slice of sourceSlices) {
    for (const t of slice.texts) {
      const baseRoom = String(t.label || 'AMBIENTE').trim().toUpperCase();
      const roomName = baseRoom ? `${slice.prefix}${baseRoom}` : '';
      const areaM2 = parseRoomAreaM2(t.area);
      if (!roomName || areaM2 === null || seenRooms.has(roomName)) continue;
      seenRooms.add(roomName);

      const { requiredLightingVA, requiredTugCount } = computeRoomNbrMinimums(baseRoom, areaM2);
      const installed = roomLoadTotals[roomName] || { lightingVA: 0, tugCount: 0 };
      const lightingOk = installed.lightingVA >= requiredLightingVA;
      const tugOk = installed.tugCount >= requiredTugCount;
      roomCompliance.push({
        room: roomName,
        areaM2,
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

  return {
    totalVA,
    lights,
    outlets,
    conduitMeters,
    circuits,
    cables,
    roomCompliance,
    bom,
    bomByRoomMap,
  };
}
