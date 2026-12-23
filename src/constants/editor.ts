import type { ProjectDocument, TitleBlockInfo } from '../types/project';

export const PIXELS_PER_METER = 60;
export const PROJECTS_DB_NAME = 'puxafio_db';
export const PROJECTS_DB_VERSION = 1;
export const PROJECTS_META_STORE = 'meta';
export const PROJECTS_STORE = 'projects';
export const THEME_KEY = 'puxafio_theme';
export const MAX_HISTORY_ENTRIES = 50;
export const UNASSIGNED_ROOM = 'SEM CÔMODO DEFINIDO';

export const DEFAULT_LAYER_VISIBILITY = {
  architecture: true,
  lighting: true,
  outlets: true,
  conduits: true,
  rooms: true,
  images: true,
  dimensions: true,
};

export const DEFAULT_TITLE_BLOCK: TitleBlockInfo = {
  client: '',
  address: '',
  engineer: '',
  crea: '',
  scale: '1:50',
  date: '',
};

export const DEFAULT_CEILING_HEIGHT_METERS = 2.8;
export const DEFAULT_CABLE_MARGIN_PERCENT = 10;

export const EMPTY_PROJECT_STATE: ProjectDocument = {
  projectName: 'Projeto Elétrico',
  gridStepMeters: 0.25,
  snapEnabled: true,
  globalSymbolScale: 0.7,
  scrollSensitivity: 0.35,
  bomByRoom: false,
  defaultVoltage: 127,
  circuitVoltages: {},
  circuitMeta: {},
  supplySystem: 'bi',
  ceilingHeightMeters: DEFAULT_CEILING_HEIGHT_METERS,
  cableMarginPercent: DEFAULT_CABLE_MARGIN_PERCENT,
  layerVisibility: { ...DEFAULT_LAYER_VISIBILITY },
  titleBlock: { ...DEFAULT_TITLE_BLOCK },
  images: [],
  walls: [],
  symbols: [],
  conduits: [],
  texts: [],
  dimensions: [],
  groups: [],
};
