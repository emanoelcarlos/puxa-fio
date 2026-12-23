export type SymbolCategory =
  | 'architecture'
  | 'lighting'
  | 'switches'
  | 'outlets'
  | 'panels'
  | 'motors_telecom'
  | 'protection';

export type SwitchSectionType = 'simple' | 'parallel' | 'inter' | 'bipolar';

export type ConduitStyle = 'ceiling' | 'wall' | 'apparent';

export type ConduitDiameterMm = 20 | 25 | 32;

export type ConduitMaterial = 'corrugated' | 'rigid';

export type OutletHeight = 'low' | 'mid' | 'high';

export type ElementKind = 'image' | 'wall' | 'conduit' | 'symbol' | 'text' | 'dimension';

export type CircuitVoltage = 127 | 220;

export type BreakerCurve = 'B' | 'C';

export type BreakerPoles = 1 | 2 | 3;

export type SupplySystem = 'mono' | 'bi' | 'tri';

export type CircuitPhaseAssignment = 'R' | 'S' | 'T' | 'RS' | 'RT' | 'ST' | 'RST';

export interface CircuitMeta {
  description?: string;
  curve?: BreakerCurve;
  poles?: BreakerPoles;
  drProtected?: boolean;
  phase?: CircuitPhaseAssignment;
  powerFactor?: number;
}

export interface LayerVisibility {
  architecture: boolean;
  lighting: boolean;
  outlets: boolean;
  conduits: boolean;
  rooms: boolean;
  images: boolean;
  dimensions?: boolean;
}

export interface TitleBlockInfo {
  client: string;
  address: string;
  engineer: string;
  crea: string;
  scale: string;
  date: string;
}

export interface SymbolMeta {
  category: SymbolCategory;
  name: string;
  defaultPower: number;
  defaultCircuit: string;
  defaultCmd?: string;
  isArch?: boolean;
}

export interface SymbolItem {
  id: string;
  type: string;
  x: number;
  y: number;
  rotation: number;
  flipX: boolean;
  flipY: boolean;
  scale: number;
  circuit?: string;
  power?: number;
  command?: string;
  customRoom?: string;
  customTag?: string;
  btu?: string;
  widthMeters?: number;
  outletCount?: number;
  outletHeight?: OutletHeight;
  sections?: SwitchSectionType[];
  labelOffsetX: number;
  labelOffsetY: number;
  locked?: boolean;
  zIndex?: number;
}

export interface WallItem {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
  color: string;
  locked?: boolean;
  zIndex?: number;
}

export interface ConduitWires {
  phase: number;
  neutral: number;
  ground: number;
  returnW: number;
}

export interface ConduitItem {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  style: ConduitStyle;
  material?: ConduitMaterial;
  diameterMm?: ConduitDiameterMm;
  circuit: string;
  gauge: string;
  wires: ConduitWires;
  color: string;
  labelOffsetX: number;
  labelOffsetY: number;
  startSymbolId?: string;
  endSymbolId?: string;
  locked?: boolean;
  zIndex?: number;
}

export interface RoomTextItem {
  id: string;
  x: number;
  y: number;
  label: string;
  area: string;
  perimeterMeters?: number;
  polygon?: Array<{ x: number; y: number }>;
  color: string;
  fontSize: number;
  fontWeight: string;
  locked?: boolean;
  zIndex?: number;
}

export interface ReferenceImageItem {
  id: string;
  src: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  locked: boolean;
  zIndex?: number;
}

export interface DimensionItem {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  offsetPx: number;
  customLabel?: string;
  color: string;
  locked?: boolean;
  zIndex?: number;
}

export interface SelectionRef {
  id: string;
  kind: ElementKind;
}

export interface ElementGroup {
  id: string;
  members: SelectionRef[];
}

export interface ProjectFloor {
  id: string;
  name: string;
  images: ReferenceImageItem[];
  walls: WallItem[];
  symbols: SymbolItem[];
  conduits: ConduitItem[];
  texts: RoomTextItem[];
  dimensions?: DimensionItem[];
  groups: ElementGroup[];
}

export interface ProjectDocument {
  projectName: string;
  gridStepMeters: number;
  snapEnabled: boolean;
  globalSymbolScale: number;
  scrollSensitivity: number;
  bomByRoom: boolean;
  defaultVoltage: CircuitVoltage;
  circuitVoltages: Record<string, CircuitVoltage>;
  circuitMeta?: Record<string, CircuitMeta>;
  supplySystem?: SupplySystem;
  demandFactor?: number;
  ceilingHeightMeters?: number;
  cableMarginPercent?: number;
  unitPricesBrl?: Record<string, number>;
  layerVisibility: LayerVisibility;
  titleBlock?: TitleBlockInfo;
  activeFloorId?: string;
  floors?: ProjectFloor[];
  images: ReferenceImageItem[];
  walls: WallItem[];
  symbols: SymbolItem[];
  conduits: ConduitItem[];
  texts: RoomTextItem[];
  dimensions?: DimensionItem[];
  groups: ElementGroup[];
}
