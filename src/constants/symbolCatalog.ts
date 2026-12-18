import type { SymbolCategory, SymbolMeta } from '../types/project';

export const CATEGORY_LABELS: Record<SymbolCategory, string> = {
  architecture: 'Architecture',
  lighting: 'Lighting',
  switches: 'Switches',
  outlets: 'Outlets',
  panels: 'Panels & Boxes',
  motors_telecom: 'Motors & Telecom',
  protection: 'Single-Line / Protection',
};

export const SYMBOL_CATALOG: Record<string, SymbolMeta> = {
  // Architecture
  door: { category: 'architecture', name: 'Door (90° Swing)', defaultPower: 0, defaultCircuit: '', isArch: true },
  window: { category: 'architecture', name: 'Window', defaultPower: 0, defaultCircuit: '', isArch: true },

  // Lighting
  light_ceiling: { category: 'lighting', name: 'Ceiling Light Point', defaultPower: 100, defaultCircuit: 'C1', defaultCmd: 'a' },
  light_recessed: { category: 'lighting', name: 'Recessed Ceiling Light', defaultPower: 100, defaultCircuit: 'C1', defaultCmd: 'a' },
  light_wall: { category: 'lighting', name: 'Wall Sconce', defaultPower: 60, defaultCircuit: 'C1', defaultCmd: 'b' },
  light_tubular: { category: 'lighting', name: 'Tubular / LED Fixture', defaultPower: 32, defaultCircuit: 'C1', defaultCmd: 'c' },
  light_tubular_emb: { category: 'lighting', name: 'Recessed Tubular Fixture', defaultPower: 32, defaultCircuit: 'C1', defaultCmd: 'c' },
  light_emergency: { category: 'lighting', name: 'Emergency Light (LE)', defaultPower: 10, defaultCircuit: 'C1', defaultCmd: '' },
  light_spot: { category: 'lighting', name: 'Directional Spot Light', defaultPower: 50, defaultCircuit: 'C1', defaultCmd: 'd' },

  // Switches & Controls
  switch_simple: { category: 'switches', name: 'Single-Pole Switch (1S)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'a' },
  switch_bipolar: { category: 'switches', name: 'Double-Pole Switch', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'a' },
  switch_parallel: { category: 'switches', name: '3-Way Switch (Parallel)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'a' },
  switch_inter: { category: 'switches', name: '4-Way Switch (Intermediate)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'a' },
  switch_double: { category: 'switches', name: '2-Gang Switch', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'a,b' },
  switch_triple: { category: 'switches', name: '3-Gang Switch', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'a,b,c' },
  switch_outlet: { category: 'switches', name: 'Switch + Outlet Combo', defaultPower: 100, defaultCircuit: 'C2', defaultCmd: 'a' },
  push_minuteria: { category: 'switches', name: 'Timer Push Button (M)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'm' },
  push_bell: { category: 'switches', name: 'Doorbell Button (Wall)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: '' },
  push_bell_floor: { category: 'switches', name: 'Doorbell Button (Floor)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: '' },
  sensor_presence: { category: 'switches', name: 'Occupancy Sensor (SP)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'a' },
  dimmer: { category: 'switches', name: 'Dimmer Switch', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'a' },

  // Outlets
  outlet_low: { category: 'outlets', name: 'Low Outlet (0.30m)', defaultPower: 100, defaultCircuit: 'C2', defaultCmd: '' },
  outlet_mid: { category: 'outlets', name: 'Mid Outlet (1.30m)', defaultPower: 100, defaultCircuit: 'C2', defaultCmd: '' },
  outlet_high: { category: 'outlets', name: 'High Outlet (2.00m)', defaultPower: 100, defaultCircuit: 'C2', defaultCmd: '' },
  outlet_double: { category: 'outlets', name: 'Double Outlet (2x)', defaultPower: 200, defaultCircuit: 'C2', defaultCmd: '' },
  outlet_triple: { category: 'outlets', name: 'Triple Outlet (3x)', defaultPower: 300, defaultCircuit: 'C2', defaultCmd: '' },
  outlet_floor: { category: 'outlets', name: 'Floor Outlet', defaultPower: 100, defaultCircuit: 'C2', defaultCmd: '' },
  outlet_tue: { category: 'outlets', name: 'Dedicated Outlet (TUE)', defaultPower: 1500, defaultCircuit: 'C3', defaultCmd: '' },
  ac_point: { category: 'outlets', name: 'Air Conditioning Point (AC)', defaultPower: 1500, defaultCircuit: 'C4', defaultCmd: '' },

  // Panels & Junction Boxes
  qdc: { category: 'panels', name: 'Distribution Panel (QDC Flush)', defaultPower: 0, defaultCircuit: 'QDC', defaultCmd: '' },
  qdc_aparente: { category: 'panels', name: 'Distribution Panel (QDC Surface)', defaultPower: 0, defaultCircuit: 'QDC', defaultCmd: '' },
  qglf_embutido: { category: 'panels', name: 'Main Panel (QGLF Flush)', defaultPower: 0, defaultCircuit: 'QGLF', defaultCmd: '' },
  qglf_aparente: { category: 'panels', name: 'Main Panel (QGLF Surface)', defaultPower: 0, defaultCircuit: 'QGLF', defaultCmd: '' },
  meter_kwh: { category: 'panels', name: 'Energy Meter (kWh)', defaultPower: 0, defaultCircuit: 'MED', defaultCmd: '' },
  box_ceiling: { category: 'panels', name: 'Junction Box (Ceiling)', defaultPower: 0, defaultCircuit: '', defaultCmd: '' },
  box_wall: { category: 'panels', name: 'Junction Box (Wall)', defaultPower: 0, defaultCircuit: '', defaultCmd: '' },
  box_floor: { category: 'panels', name: 'Junction Box (Floor)', defaultPower: 0, defaultCircuit: '', defaultCmd: '' },

  // Motors, Signaling & Telecom
  motor: { category: 'motors_telecom', name: 'Electric Motor / Pump (M)', defaultPower: 750, defaultCircuit: 'C5', defaultCmd: '' },
  transformer: { category: 'motors_telecom', name: 'Transformer / Ballast (T)', defaultPower: 0, defaultCircuit: '', defaultCmd: '' },
  bell_siren: { category: 'motors_telecom', name: 'Bell / Buzzer / Siren', defaultPower: 15, defaultCircuit: 'C1', defaultCmd: '' },
  intercom: { category: 'motors_telecom', name: 'Intercom (INT)', defaultPower: 0, defaultCircuit: 'INT', defaultCmd: '' },
  internet_point: { category: 'motors_telecom', name: 'Data / Network Point (RJ45)', defaultPower: 0, defaultCircuit: 'LOG', defaultCmd: '' },
  tv_point: { category: 'motors_telecom', name: 'Antenna / TV Point', defaultPower: 0, defaultCircuit: 'TV', defaultCmd: '' },
  tel_ext: { category: 'motors_telecom', name: 'External Telephone Line', defaultPower: 0, defaultCircuit: 'TEL', defaultCmd: '' },
  tel_int: { category: 'motors_telecom', name: 'Internal Telephone Extension', defaultPower: 0, defaultCircuit: 'TEL', defaultCmd: '' },

  // Single-Line / Protection (NBR IEC 60617)
  breaker_1p: { category: 'protection', name: '1-Pole Circuit Breaker (1P)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: '' },
  idr_device: { category: 'protection', name: 'Residual Current Device (IDR / DR)', defaultPower: 0, defaultCircuit: 'DR', defaultCmd: '' },
  dps_device: { category: 'protection', name: 'Surge Protection Device (DPS)', defaultPower: 0, defaultCircuit: 'DPS', defaultCmd: '' },
  ground_pe: { category: 'protection', name: 'Grounding Electrode (PE)', defaultPower: 0, defaultCircuit: 'PE', defaultCmd: '' },
};
