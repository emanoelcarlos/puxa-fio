import type { SymbolCategory, SymbolMeta } from '../types/project';

export const CATEGORY_LABELS: Record<SymbolCategory, string> = {
  architecture: 'Arquitetura',
  lighting: 'Iluminação',
  switches: 'Interruptores',
  outlets: 'Tomadas',
  panels: 'Quadros & Caixas',
  motors_telecom: 'Motores & Telecom',
  protection: 'Unifilar / Proteção',
};

export const SYMBOL_CATALOG: Record<string, SymbolMeta> = {
  // Architecture
  door: { category: 'architecture', name: 'Porta (Abertura 90°)', defaultPower: 0, defaultCircuit: '', isArch: true },
  window: { category: 'architecture', name: 'Janela', defaultPower: 0, defaultCircuit: '', isArch: true },

  // Lighting
  light_ceiling: { category: 'lighting', name: 'Ponto de Luz no Teto', defaultPower: 100, defaultCircuit: 'C1', defaultCmd: 'a' },
  light_recessed: { category: 'lighting', name: 'Ponto de Luz Embutido (Teto)', defaultPower: 100, defaultCircuit: 'C1', defaultCmd: 'a' },
  light_wall: { category: 'lighting', name: 'Arandela (Parede)', defaultPower: 60, defaultCircuit: 'C1', defaultCmd: 'b' },
  light_tubular: { category: 'lighting', name: 'Luminária Tubular / LED', defaultPower: 32, defaultCircuit: 'C1', defaultCmd: 'c' },
  light_tubular_emb: { category: 'lighting', name: 'Luminária Tubular Embutida', defaultPower: 32, defaultCircuit: 'C1', defaultCmd: 'c' },
  light_emergency: { category: 'lighting', name: 'Luz de Emergência (LE)', defaultPower: 10, defaultCircuit: 'C1', defaultCmd: '' },
  light_spot: { category: 'lighting', name: 'Spot / Dicróica Direcionável', defaultPower: 50, defaultCircuit: 'C1', defaultCmd: 'd' },

  // Switches & Controls
  switch_simple: { category: 'switches', name: 'Interruptor Simples (1S)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'a' },
  switch_bipolar: { category: 'switches', name: 'Interruptor Bipolar Simples', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'a' },
  switch_parallel: { category: 'switches', name: 'Interruptor Paralelo (3-Way)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'a' },
  switch_inter: { category: 'switches', name: 'Interruptor Intermediário (4-Way)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'a' },
  switch_double: { category: 'switches', name: 'Interruptor Múltiplo (2 Seções)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'a,b' },
  switch_triple: { category: 'switches', name: 'Interruptor Múltiplo (3 Seções)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'a,b,c' },
  switch_outlet: { category: 'switches', name: 'Conjunto Interruptor + Tomada', defaultPower: 100, defaultCircuit: 'C2', defaultCmd: 'a' },
  push_minuteria: { category: 'switches', name: 'Botão de Minuteria (M)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'm' },
  push_bell: { category: 'switches', name: 'Botão de Campainha (Parede)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: '' },
  push_bell_floor: { category: 'switches', name: 'Botão de Campainha (Piso)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: '' },
  sensor_presence: { category: 'switches', name: 'Sensor de Presença (SP)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'a' },
  dimmer: { category: 'switches', name: 'Dimmer (Variador)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: 'a' },

  // Outlets
  outlet_low: { category: 'outlets', name: 'Tomada Simples Baixa (0,30m)', defaultPower: 100, defaultCircuit: 'C2', defaultCmd: '' },
  outlet_mid: { category: 'outlets', name: 'Tomada Simples Média (1,30m)', defaultPower: 100, defaultCircuit: 'C2', defaultCmd: '' },
  outlet_high: { category: 'outlets', name: 'Tomada Simples Alta (2,00m)', defaultPower: 100, defaultCircuit: 'C2', defaultCmd: '' },
  outlet_double: { category: 'outlets', name: 'Tomada Dupla (2x)', defaultPower: 200, defaultCircuit: 'C2', defaultCmd: '' },
  outlet_triple: { category: 'outlets', name: 'Tomada Tripla (3x)', defaultPower: 300, defaultCircuit: 'C2', defaultCmd: '' },
  outlet_floor: { category: 'outlets', name: 'Tomada no Piso', defaultPower: 100, defaultCircuit: 'C2', defaultCmd: '' },
  outlet_tue: { category: 'outlets', name: 'Tomada Uso Específico (TUE)', defaultPower: 1500, defaultCircuit: 'C3', defaultCmd: '' },
  ac_point: { category: 'outlets', name: 'Ponto Ar Condicionado (AC)', defaultPower: 1500, defaultCircuit: 'C4', defaultCmd: '' },

  // Panels & Junction Boxes
  qdc: { category: 'panels', name: 'Quadro de Distribuição (QDC Emb.)', defaultPower: 0, defaultCircuit: 'QDC', defaultCmd: '' },
  qdc_aparente: { category: 'panels', name: 'Quadro de Distribuição (QDC Apar.)', defaultPower: 0, defaultCircuit: 'QDC', defaultCmd: '' },
  qglf_embutido: { category: 'panels', name: 'Quadro Geral (QGLF Embutido)', defaultPower: 0, defaultCircuit: 'QGLF', defaultCmd: '' },
  qglf_aparente: { category: 'panels', name: 'Quadro Geral (QGLF Aparente)', defaultPower: 0, defaultCircuit: 'QGLF', defaultCmd: '' },
  meter_kwh: { category: 'panels', name: 'Medidor de Energia (kWh)', defaultPower: 0, defaultCircuit: 'MED', defaultCmd: '' },
  box_ceiling: { category: 'panels', name: 'Caixa de Passagem (Teto)', defaultPower: 0, defaultCircuit: '', defaultCmd: '' },
  box_wall: { category: 'panels', name: 'Caixa de Passagem (Parede)', defaultPower: 0, defaultCircuit: '', defaultCmd: '' },
  box_floor: { category: 'panels', name: 'Caixa de Passagem (Piso)', defaultPower: 0, defaultCircuit: '', defaultCmd: '' },

  // Motors, Signaling & Telecom
  motor: { category: 'motors_telecom', name: 'Motor Elétrico / Bomba (M)', defaultPower: 750, defaultCircuit: 'C5', defaultCmd: '' },
  transformer: { category: 'motors_telecom', name: 'Transformador / Reator (T)', defaultPower: 0, defaultCircuit: '', defaultCmd: '' },
  bell_siren: { category: 'motors_telecom', name: 'Campainha / Cigarra / Sirene', defaultPower: 15, defaultCircuit: 'C1', defaultCmd: '' },
  intercom: { category: 'motors_telecom', name: 'Interfone / Porteiro (INT)', defaultPower: 0, defaultCircuit: 'INT', defaultCmd: '' },
  internet_point: { category: 'motors_telecom', name: 'Ponto de Internet / Lógica (RJ45)', defaultPower: 0, defaultCircuit: 'LOG', defaultCmd: '' },
  tv_point: { category: 'motors_telecom', name: 'Ponto de Antena / TV', defaultPower: 0, defaultCircuit: 'TV', defaultCmd: '' },
  tel_ext: { category: 'motors_telecom', name: 'Telefone Externo (Rede Pública)', defaultPower: 0, defaultCircuit: 'TEL', defaultCmd: '' },
  tel_int: { category: 'motors_telecom', name: 'Telefone Interno (Ramal/PABX)', defaultPower: 0, defaultCircuit: 'TEL', defaultCmd: '' },

  // Single-Line / Protection (NBR IEC 60617)
  breaker_1p: { category: 'protection', name: 'Disjuntor Monopolar (1P)', defaultPower: 0, defaultCircuit: 'C1', defaultCmd: '' },
  idr_device: { category: 'protection', name: 'Interruptor Diferencial (IDR / DR)', defaultPower: 0, defaultCircuit: 'DR', defaultCmd: '' },
  dps_device: { category: 'protection', name: 'Protetor contra Surtos (DPS)', defaultPower: 0, defaultCircuit: 'DPS', defaultCmd: '' },
  ground_pe: { category: 'protection', name: 'Aterramento / Haste (PE)', defaultPower: 0, defaultCircuit: 'PE', defaultCmd: '' },
};
