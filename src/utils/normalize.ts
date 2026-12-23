import {
  DEFAULT_CABLE_MARGIN_PERCENT,
  DEFAULT_CEILING_HEIGHT_METERS,
  DEFAULT_LAYER_VISIBILITY,
  DEFAULT_TITLE_BLOCK,
  EMPTY_PROJECT_STATE,
} from '../constants/editor';
import type {
  BreakerCurve,
  BreakerPoles,
  CircuitMeta,
  CircuitPhaseAssignment,
  ConduitDiameterMm,
  ConduitItem,
  ConduitMaterial,
  ConduitStyle,
  DimensionItem,
  ProjectDocument,
  ProjectFloor,
  ReferenceImageItem,
  RoomTextItem,
  SupplySystem,
  SwitchSectionType,
  SymbolItem,
  WallItem,
} from '../types/project';
import { DEFAULT_FLOOR_ID, DEFAULT_FLOOR_NAME } from './floors';
import { uid } from './id';

const OUTLET_TYPES = new Set([
  'outlet_low',
  'outlet_mid',
  'outlet_high',
  'outlet_double',
  'outlet_triple',
  'outlet_floor',
  'outlet_tue',
]);

const MULTI_SWITCH_TYPES = new Set([
  'switch_simple',
  'switch_bipolar',
  'switch_parallel',
  'switch_inter',
  'switch_double',
  'switch_triple',
  'switch_outlet',
]);

const VALID_SECTION_TYPES = new Set<SwitchSectionType>(['simple', 'parallel', 'inter', 'bipolar']);

export function isOutletSymbol(type: string): boolean {
  return OUTLET_TYPES.has(type);
}

export function isMultiSwitchSymbol(type: string): boolean {
  return MULTI_SWITCH_TYPES.has(type);
}

export function getDefaultSectionsForSwitch(type: string): SwitchSectionType[] {
  if (type === 'switch_bipolar') return ['bipolar'];
  if (type === 'switch_parallel') return ['parallel'];
  if (type === 'switch_inter') return ['inter'];
  if (type === 'switch_double') return ['simple', 'simple'];
  if (type === 'switch_triple') return ['simple', 'simple', 'simple'];
  return ['simple'];
}

function normalizeSectionList(sections: unknown, fallbackType: string): SwitchSectionType[] {
  if (!Array.isArray(sections) || sections.length === 0) {
    return getDefaultSectionsForSwitch(fallbackType);
  }
  return sections.map((sec) => {
    const raw =
      typeof sec === 'object' && sec !== null
        ? String((sec as { type?: unknown; kind?: unknown }).type ?? (sec as { kind?: unknown }).kind ?? 'simple')
        : String(sec ?? 'simple');
    return VALID_SECTION_TYPES.has(raw as SwitchSectionType) ? (raw as SwitchSectionType) : 'simple';
  });
}

type RawSymbolInput = Partial<SymbolItem> & {
  angle?: unknown;
  rot?: unknown;
  orientation?: unknown;
};

export function normalizeSymbol(raw: RawSymbolInput): SymbolItem {
  const rawType = String(raw.type || '').toLowerCase();
  const rawCircuit = String(raw.circuit || '').toUpperCase();
  const rawCmd = String(raw.command || '').toUpperCase();

  let type = String(raw.type || 'light_ceiling');
  if (
    ['internet_point', 'network_point', 'data_point', 'rj45', 'logic_point'].includes(rawType) ||
    (isOutletSymbol(rawType) && (rawCircuit.startsWith('LOG') || rawCmd === 'LOG' || rawCmd === 'RJ45'))
  ) {
    type = 'internet_point';
  }

  const rawRot = raw.rotation ?? raw.angle ?? raw.rot ?? raw.orientation;
  const rotation =
    rawRot !== undefined && rawRot !== null && !Number.isNaN(Number(rawRot)) ? Number(rawRot) : 0;

  const scale = typeof raw.scale === 'number' && !Number.isNaN(raw.scale) ? raw.scale : 1.0;

  const normalized: SymbolItem = {
    ...raw,
    id: raw.id || uid('sym'),
    type,
    x: Number(raw.x) || 0,
    y: Number(raw.y) || 0,
    rotation,
    flipX: Boolean(raw.flipX),
    flipY: Boolean(raw.flipY),
    scale,
    labelOffsetX: typeof raw.labelOffsetX === 'number' && !Number.isNaN(raw.labelOffsetX) ? raw.labelOffsetX : 0,
    labelOffsetY: typeof raw.labelOffsetY === 'number' && !Number.isNaN(raw.labelOffsetY) ? raw.labelOffsetY : 0,
    locked: Boolean(raw.locked),
  };

  if (isOutletSymbol(type)) {
    normalized.outletCount = raw.outletCount || (type === 'outlet_triple' ? 3 : type === 'outlet_double' ? 2 : 1);
    normalized.outletHeight =
      raw.outletHeight || (type === 'outlet_high' ? 'high' : type === 'outlet_mid' ? 'mid' : 'low');
  }

  if (isMultiSwitchSymbol(type)) {
    normalized.sections = normalizeSectionList(raw.sections, type);
  }

  if (type === 'window' && !normalized.widthMeters) {
    normalized.widthMeters = 1.2;
  }

  if (type === 'door' && !normalized.widthMeters) {
    normalized.widthMeters = 0.8;
  }

  if (type === 'internet_point' && typeof normalized.customTag !== 'string') {
    normalized.customTag = 'LOG';
  }

  return normalized;
}

type RawWallInput = Partial<WallItem> & { fill?: string; stroke?: string };

export function normalizeWall(raw: RawWallInput): WallItem {
  return {
    id: raw.id || uid('wall'),
    x1: Number(raw.x1) || 0,
    y1: Number(raw.y1) || 0,
    x2: Number(raw.x2) || 0,
    y2: Number(raw.y2) || 0,
    thickness: Number(raw.thickness) || 8,
    color: raw.color ?? raw.fill ?? raw.stroke ?? '',
    locked: Boolean(raw.locked),
    zIndex: raw.zIndex,
  };
}

type RawConduitInput = Partial<ConduitItem> & { stroke?: string };

export function normalizeConduit(raw: RawConduitInput): ConduitItem {
  const validStyles: ConduitStyle[] = ['ceiling', 'wall', 'apparent'];
  const style: ConduitStyle = validStyles.includes(raw.style as ConduitStyle)
    ? (raw.style as ConduitStyle)
    : 'ceiling';
  const validDiameters: ConduitDiameterMm[] = [20, 25, 32];
  const diameterMm: ConduitDiameterMm = validDiameters.includes(raw.diameterMm as ConduitDiameterMm)
    ? (raw.diameterMm as ConduitDiameterMm)
    : 20;
  const material: ConduitMaterial = raw.material === 'rigid' ? 'rigid' : 'corrugated';

  return {
    id: raw.id || uid('cond'),
    x1: Number(raw.x1) || 0,
    y1: Number(raw.y1) || 0,
    x2: Number(raw.x2) || 0,
    y2: Number(raw.y2) || 0,
    cx: Number(raw.cx) || 0,
    cy: Number(raw.cy) || 0,
    style,
    material,
    diameterMm,
    circuit: raw.circuit ?? 'C1',
    gauge: raw.gauge ?? '2.5mm²',
    color: raw.color ?? raw.stroke ?? '',
    wires: {
      phase: Number(raw.wires?.phase) || 0,
      neutral: Number(raw.wires?.neutral) || 0,
      ground: Number(raw.wires?.ground) || 0,
      returnW: Number(raw.wires?.returnW) || 0,
    },
    labelOffsetX: typeof raw.labelOffsetX === 'number' && !Number.isNaN(raw.labelOffsetX) ? raw.labelOffsetX : 0,
    labelOffsetY: typeof raw.labelOffsetY === 'number' && !Number.isNaN(raw.labelOffsetY) ? raw.labelOffsetY : 0,
    startSymbolId: raw.startSymbolId || undefined,
    endSymbolId: raw.endSymbolId || undefined,
    locked: Boolean(raw.locked),
    zIndex: raw.zIndex,
  };
}

type RawTextInput = Partial<RoomTextItem> & { text?: string; name?: string };

export function normalizeText(raw: RawTextInput): RoomTextItem {
  const polygon = Array.isArray(raw.polygon)
    ? raw.polygon
        .filter((pt) => pt && typeof pt.x === 'number' && typeof pt.y === 'number')
        .map((pt) => ({ x: Number(pt.x), y: Number(pt.y) }))
    : undefined;
  const rawPerim = Number(raw.perimeterMeters);
  const perimeterMeters =
    raw.perimeterMeters !== undefined && Number.isFinite(rawPerim) && rawPerim > 0
      ? Math.round(rawPerim * 100) / 100
      : undefined;

  return {
    id: raw.id || uid('txt'),
    x: Number(raw.x) || 0,
    y: Number(raw.y) || 0,
    label: String(raw.label ?? raw.text ?? raw.name ?? 'AMBIENTE').toUpperCase(),
    area: raw.area ?? '',
    perimeterMeters,
    polygon: polygon && polygon.length >= 3 ? polygon : undefined,
    color: raw.color ?? '',
    fontSize: Number(raw.fontSize) || 11,
    fontWeight: raw.fontWeight || '700',
    locked: Boolean(raw.locked),
    zIndex: raw.zIndex,
  };
}

export function normalizeImage(raw: Partial<ReferenceImageItem>): ReferenceImageItem {
  return {
    id: raw.id || uid('img'),
    src: raw.src || '',
    x: Number(raw.x) || 0,
    y: Number(raw.y) || 0,
    width: Number(raw.width) || 320,
    height: Number(raw.height) || 240,
    opacity: typeof raw.opacity === 'number' ? raw.opacity : 0.65,
    locked: Boolean(raw.locked),
    zIndex: raw.zIndex,
  };
}

export function normalizeDimension(raw: Partial<DimensionItem>): DimensionItem {
  return {
    id: raw.id || uid('dim'),
    x1: Number(raw.x1) || 0,
    y1: Number(raw.y1) || 0,
    x2: Number(raw.x2) || 0,
    y2: Number(raw.y2) || 0,
    offsetPx: typeof raw.offsetPx === 'number' && Number.isFinite(raw.offsetPx) ? raw.offsetPx : 18,
    customLabel: typeof raw.customLabel === 'string' ? raw.customLabel : undefined,
    color: raw.color ?? '',
    locked: Boolean(raw.locked),
    zIndex: raw.zIndex,
  };
}

export function normalizeFloor(raw: Partial<ProjectFloor>, fallbackName = DEFAULT_FLOOR_NAME): ProjectFloor {
  return {
    id: raw.id || uid('floor'),
    name: String(raw.name || fallbackName).trim() || fallbackName,
    images: (raw.images || []).map(normalizeImage),
    walls: (raw.walls || []).map(normalizeWall),
    symbols: (raw.symbols || []).map(normalizeSymbol),
    conduits: (raw.conduits || []).map(normalizeConduit),
    texts: (raw.texts || []).map(normalizeText),
    dimensions: (raw.dimensions || []).map(normalizeDimension),
    groups: raw.groups || [],
  };
}

export function normalizeProjectDocument(raw: Partial<ProjectDocument>): ProjectDocument {
  const defaultVoltage = raw.defaultVoltage === 220 ? 220 : 127;
  const rawCeiling = Number(raw.ceilingHeightMeters);
  const ceilingHeightMeters =
    Number.isFinite(rawCeiling) && rawCeiling >= 2 && rawCeiling <= 6
      ? Math.round(rawCeiling * 100) / 100
      : DEFAULT_CEILING_HEIGHT_METERS;
  const rawMargin = Number(raw.cableMarginPercent);
  const cableMarginPercent =
    raw.cableMarginPercent !== undefined && Number.isFinite(rawMargin) && rawMargin >= 0 && rawMargin <= 50
      ? Math.round(rawMargin)
      : DEFAULT_CABLE_MARGIN_PERCENT;
  const unitPricesBrl: Record<string, number> = {};
  if (raw.unitPricesBrl && typeof raw.unitPricesBrl === 'object') {
    for (const [k, v] of Object.entries(raw.unitPricesBrl)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) {
        unitPricesBrl[k] = Math.round(n * 100) / 100;
      }
    }
  }
  const circuitVoltages: Record<string, 127 | 220> = {};
  if (raw.circuitVoltages && typeof raw.circuitVoltages === 'object') {
    for (const [k, v] of Object.entries(raw.circuitVoltages)) {
      if (v === 127 || v === 220) circuitVoltages[k] = v;
    }
  }
  const validPhases = new Set<CircuitPhaseAssignment>(['R', 'S', 'T', 'RS', 'RT', 'ST', 'RST']);
  const circuitMeta: Record<string, CircuitMeta> = {};
  if (raw.circuitMeta && typeof raw.circuitMeta === 'object') {
    for (const [k, v] of Object.entries(raw.circuitMeta)) {
      if (!v || typeof v !== 'object') continue;
      const entry: CircuitMeta = {};
      if (typeof v.description === 'string') entry.description = v.description;
      if (v.curve === 'B' || v.curve === 'C') entry.curve = v.curve as BreakerCurve;
      if (v.poles === 1 || v.poles === 2 || v.poles === 3) entry.poles = v.poles as BreakerPoles;
      if (typeof v.drProtected === 'boolean') entry.drProtected = v.drProtected;
      if (validPhases.has(v.phase as CircuitPhaseAssignment)) {
        entry.phase = v.phase as CircuitPhaseAssignment;
      }
      if (
        typeof v.powerFactor === 'number' &&
        Number.isFinite(v.powerFactor) &&
        v.powerFactor >= 0.5 &&
        v.powerFactor <= 1
      ) {
        entry.powerFactor = Math.round(v.powerFactor * 100) / 100;
      }
      circuitMeta[k] = entry;
    }
  }
  const supplySystem: SupplySystem =
    raw.supplySystem === 'mono' || raw.supplySystem === 'tri' ? raw.supplySystem : 'bi';
  const rawDemand = Number(raw.demandFactor);
  const demandFactor =
    raw.demandFactor !== undefined && Number.isFinite(rawDemand) && rawDemand >= 0.3 && rawDemand <= 1
      ? Math.round(rawDemand * 100) / 100
      : undefined;

  const topImages = (raw.images || []).map(normalizeImage);
  const topWalls = (raw.walls || []).map(normalizeWall);
  const topSymbols = (raw.symbols || []).map(normalizeSymbol);
  const topConduits = (raw.conduits || []).map(normalizeConduit);
  const topTexts = (raw.texts || []).map(normalizeText);
  const topDimensions = (raw.dimensions || []).map(normalizeDimension);
  const topGroups = raw.groups || [];

  let floors: ProjectFloor[];
  let activeFloorId: string;

  if (Array.isArray(raw.floors) && raw.floors.length > 0) {
    floors = raw.floors.map((f, idx) =>
      normalizeFloor(f, idx === 0 ? DEFAULT_FLOOR_NAME : `${idx}º Pavimento`)
    );
    activeFloorId =
      raw.activeFloorId && floors.some((f) => f.id === raw.activeFloorId)
        ? raw.activeFloorId
        : floors[0].id;

    // Prefer top-level arrays if the raw input had them populated (backwards-compatible with partial mutations)
    const activeFloor = floors.find((f) => f.id === activeFloorId) || floors[0];
    const hasExplicitTopLevel =
      raw.images !== undefined ||
      raw.walls !== undefined ||
      raw.symbols !== undefined ||
      raw.conduits !== undefined ||
      raw.texts !== undefined ||
      raw.dimensions !== undefined ||
      raw.groups !== undefined;

    if (hasExplicitTopLevel) {
      activeFloor.images = raw.images !== undefined ? topImages : activeFloor.images;
      activeFloor.walls = raw.walls !== undefined ? topWalls : activeFloor.walls;
      activeFloor.symbols = raw.symbols !== undefined ? topSymbols : activeFloor.symbols;
      activeFloor.conduits = raw.conduits !== undefined ? topConduits : activeFloor.conduits;
      activeFloor.texts = raw.texts !== undefined ? topTexts : activeFloor.texts;
      activeFloor.dimensions =
        raw.dimensions !== undefined ? topDimensions : activeFloor.dimensions || [];
      activeFloor.groups = raw.groups !== undefined ? topGroups : activeFloor.groups;
    }

    return {
      ...EMPTY_PROJECT_STATE,
      ...raw,
      projectName: raw.projectName || EMPTY_PROJECT_STATE.projectName,
      defaultVoltage,
      circuitVoltages,
      circuitMeta,
      supplySystem,
      demandFactor,
      ceilingHeightMeters,
      cableMarginPercent,
      unitPricesBrl,
      layerVisibility: {
        ...DEFAULT_LAYER_VISIBILITY,
        ...(raw.layerVisibility || {}),
      },
      titleBlock: {
        ...DEFAULT_TITLE_BLOCK,
        ...(raw.titleBlock || {}),
      },
      activeFloorId,
      floors,
      images: activeFloor.images,
      walls: activeFloor.walls,
      symbols: activeFloor.symbols,
      conduits: activeFloor.conduits,
      texts: activeFloor.texts,
      dimensions: activeFloor.dimensions || [],
      groups: activeFloor.groups,
    };
  }

  activeFloorId = raw.activeFloorId || DEFAULT_FLOOR_ID;
  floors = [
    {
      id: activeFloorId,
      name: DEFAULT_FLOOR_NAME,
      images: topImages,
      walls: topWalls,
      symbols: topSymbols,
      conduits: topConduits,
      texts: topTexts,
      dimensions: topDimensions,
      groups: topGroups,
    },
  ];

  return {
    ...EMPTY_PROJECT_STATE,
    ...raw,
    projectName: raw.projectName || EMPTY_PROJECT_STATE.projectName,
    defaultVoltage,
    circuitVoltages,
    circuitMeta,
    supplySystem,
    demandFactor,
    ceilingHeightMeters,
    cableMarginPercent,
    unitPricesBrl,
    layerVisibility: {
      ...DEFAULT_LAYER_VISIBILITY,
      ...(raw.layerVisibility || {}),
    },
    titleBlock: {
      ...DEFAULT_TITLE_BLOCK,
      ...(raw.titleBlock || {}),
    },
    activeFloorId,
    floors,
    images: topImages,
    walls: topWalls,
    symbols: topSymbols,
    conduits: topConduits,
    texts: topTexts,
    dimensions: topDimensions,
    groups: topGroups,
  };
}
