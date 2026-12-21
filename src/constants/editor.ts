import type { ProjectDocument, TitleBlockInfo } from '../types/project';

export const PIXELS_PER_METER = 60;
export const STORAGE_KEY = 'eletrocad_nbr_v3';
export const PROJECTS_STORAGE_KEY = 'puxafio_projects_v1';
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
};

export const DEFAULT_TITLE_BLOCK: TitleBlockInfo = {
  client: '',
  address: '',
  engineer: '',
  crea: '',
  scale: '1:50',
  date: '',
};

export const EMPTY_PROJECT_STATE: ProjectDocument = {
  projectName: 'Projeto Elétrico',
  gridStepMeters: 0.25,
  snapEnabled: true,
  globalSymbolScale: 0.7,
  scrollSensitivity: 0.35,
  bomByRoom: false,
  defaultVoltage: 127,
  circuitVoltages: {},
  layerVisibility: { ...DEFAULT_LAYER_VISIBILITY },
  titleBlock: { ...DEFAULT_TITLE_BLOCK },
  images: [],
  walls: [],
  symbols: [],
  conduits: [],
  texts: [],
  groups: [],
};
