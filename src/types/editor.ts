import type {
  BreakerCurve,
  BreakerPoles,
  CircuitPhaseAssignment,
  CircuitVoltage,
  ConduitDiameterMm,
  ConduitMaterial,
  ElementKind,
  ProjectDocument,
  SelectionRef,
  SupplySystem,
} from './project';

export type EditorTool = 'select' | 'pan' | 'wall' | 'conduit' | 'text' | 'ruler' | 'area';

export type LayerDirection = 'bottom' | 'down' | 'up' | 'top';

export type FlipAxis = 'horizontal' | 'vertical';

export type AlignAction =
  | 'left'
  | 'center-x'
  | 'right'
  | 'top'
  | 'center-y'
  | 'bottom'
  | 'distribute-x'
  | 'distribute-y';

export interface SmartGuideLine {
  axis: 'x' | 'y';
  coord: number;
  from: number;
  to: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface ImageCalibrationState {
  imageId: string;
  p1: Point2D | null;
  p2: Point2D | null;
}

export interface ViewportState {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export type DragHandle =
  | { type: 'move' }
  | { type: 'label'; symbolId: string }
  | { type: 'conduit-label'; conduitId: string }
  | { type: 'rotate'; symbolId: string }
  | { type: 'conduit-control'; conduitId: string }
  | { type: 'conduit-p1'; conduitId: string }
  | { type: 'conduit-p2'; conduitId: string }
  | { type: 'wall-p1'; wallId: string }
  | { type: 'wall-p2'; wallId: string }
  | { type: 'dim-p1'; dimId: string }
  | { type: 'dim-p2'; dimId: string };

export interface CanvasInteractionState {
  tool: EditorTool;
  selectedItems: SelectionRef[];
  isPanning: boolean;
  isDragging: boolean;
  dragHandle: DragHandle;
  isDrawing: boolean;
  isMarquee: boolean;
  spacePressed: boolean;
  dragStartScreen: Point2D;
  dragStartWorld: Point2D;
  dragSnapshot: ProjectDocument | null;
  drawStart: Point2D | null;
  mouseWorld: Point2D;
  rulerStart: Point2D | null;
  rulerEnd: Point2D | null;
  rulerMeasuring: boolean;
  areaStart: Point2D | null;
  areaEnd: Point2D | null;
  areaMeasuring: boolean;
  marqueeStart: Point2D;
  marqueeEnd: Point2D;
  snapTarget: Point2D | null;
  smartGuides: SmartGuideLine[];
  calibration: ImageCalibrationState | null;
}

export type LayeredItem =
  | { kind: 'image'; item: ProjectDocument['images'][number]; order: number }
  | { kind: 'wall'; item: ProjectDocument['walls'][number]; order: number }
  | { kind: 'conduit'; item: ProjectDocument['conduits'][number]; order: number }
  | { kind: 'symbol'; item: ProjectDocument['symbols'][number]; order: number }
  | { kind: 'text'; item: ProjectDocument['texts'][number]; order: number }
  | { kind: 'dimension'; item: NonNullable<ProjectDocument['dimensions']>[number]; order: number };

export interface CircuitSummary {
  points: number;
  va: number;
  watts: number;
  powerFactor: number;
  voltage: CircuitVoltage;
  currentAmps: number;
  suggestedBreakerAmps: number;
  suggestedGauge: string;
  isLightingOnly: boolean;
  overloadWarning: string | null;
  description: string;
  curve: BreakerCurve;
  poles: BreakerPoles;
  drProtected: boolean;
  requiresDr: boolean;
  hasSharedHighPowerTue: boolean;
  phase: CircuitPhaseAssignment;
  groupingFactor: number;
  maxGroupedCircuits: number;
  estimatedDistanceMeters: number;
  voltageDropPercent: number;
  voltageDropExceedsLimit: boolean;
}

export interface PhaseLoadEntry {
  phase: 'R' | 'S' | 'T';
  va: number;
  watts: number;
  currentAmps: number;
}

export interface MainSupplySummary {
  supplySystem: SupplySystem;
  demandFactor: number;
  isAutoDemandFactor: boolean;
  demandedVA: number;
  demandedWatts: number;
  designCurrentAmps: number;
  mainBreakerAmps: number;
  mainBreakerPoles: 1 | 2 | 3;
  feederGauge: string;
  phases: PhaseLoadEntry[];
  imbalancePercent: number;
}

export interface CableSummaryEntry {
  gauge: string;
  phaseMeters: number;
  neutralMeters: number;
  groundMeters: number;
  returnMeters: number;
  totalMeters: number;
}

export interface ConduitSummaryEntry {
  material: ConduitMaterial;
  diameterMm: ConduitDiameterMm;
  meters: number;
}

export interface ConduitFillInfo {
  totalWires: number;
  fillPercent: number;
  maxFillPercent: number;
  isOverfilled: boolean;
  recommendedDiameterMm: ConduitDiameterMm;
}

export interface RoomNbrCompliance {
  room: string;
  areaM2: number;
  perimeterMeters: number;
  hasExactPolygon: boolean;
  installedLightingVA: number;
  requiredLightingVA: number;
  installedTugCount: number;
  requiredTugCount: number;
  lightingOk: boolean;
  tugOk: boolean;
  isCompliant: boolean;
}

export type AuditIssueKind =
  | 'orphan-switch-command'
  | 'orphan-light-command'
  | 'conduit-gauge-undersized'
  | 'conduit-overfilled'
  | 'unconnected-point'
  | 'missing-dr-wet-area'
  | 'shared-tue-over-10a'
  | 'voltage-drop-exceeded';

export interface ElectricalAuditIssue {
  id: string;
  kind: AuditIssueKind;
  severity: 'warning' | 'error';
  title: string;
  detail: string;
  targets: SelectionRef[];
}

export interface ProjectSchedule {
  totalVA: number;
  totalWatts: number;
  lights: number;
  outlets: number;
  conduitHorizontalMeters: number;
  conduitVerticalMeters: number;
  conduitMarginMeters: number;
  conduitMeters: number;
  ceilingHeightMeters: number;
  cableMarginPercent: number;
  mainSupply: MainSupplySummary;
  circuits: Record<string, CircuitSummary>;
  cables: CableSummaryEntry[];
  conduitBreakdown: ConduitSummaryEntry[];
  overfilledConduitIds: string[];
  auditIssues: ElectricalAuditIssue[];
  roomCompliance: RoomNbrCompliance[];
  bom: Record<string, number>;
  bomByRoomMap: Record<string, Record<string, number>>;
}

export interface ContextMenuPosition {
  x: number;
  y: number;
}

export type DocumentElementByKind<K extends ElementKind> = K extends 'image'
  ? ProjectDocument['images'][number]
  : K extends 'wall'
  ? ProjectDocument['walls'][number]
  : K extends 'conduit'
  ? ProjectDocument['conduits'][number]
  : K extends 'symbol'
  ? ProjectDocument['symbols'][number]
  : K extends 'text'
  ? ProjectDocument['texts'][number]
  : NonNullable<ProjectDocument['dimensions']>[number];
