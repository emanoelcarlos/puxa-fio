import { describe, expect, it } from 'vitest';
import { EMPTY_PROJECT_STATE, PIXELS_PER_METER } from '../constants/editor';
import {
  buildBudgetCsvContent,
  computeCommercialBom,
  computeProjectBudget,
  formatBrl,
} from './budget';
import { normalizeConduit, normalizeSymbol } from './normalize';

describe('commercial BOM and budget estimator (PF-30)', () => {
  it('infers boxes (octogonal, 4x2, 4x4), plates, breakers, DPS, IDR, conduits, and cables', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      cableMarginPercent: 0,
      supplySystem: 'bi' as const,
      circuitMeta: {
        C2: { drProtected: true },
      },
      symbols: [
        normalizeSymbol({ id: 'l1', type: 'light_ceiling', x: 0, y: 0, circuit: 'C1', power: 100 }),
        normalizeSymbol({ id: 'l2', type: 'light_recessed', x: 60, y: 0, circuit: 'C1', power: 100 }),
        normalizeSymbol({ id: 'sw1', type: 'switch_simple', x: 0, y: 60, circuit: 'C1', command: 'a' }),
        normalizeSymbol({ id: 'o1', type: 'outlet_low', x: 120, y: 60, circuit: 'C2', power: 600 }),
        normalizeSymbol({ id: 'b1', type: 'box_wall', x: 180, y: 60 }),
      ],
      conduits: [
        normalizeConduit({
          id: 'c1',
          x1: 0,
          y1: 0,
          x2: PIXELS_PER_METER * 4,
          y2: 0,
          cx: PIXELS_PER_METER * 2,
          cy: 0,
          material: 'rigid',
          diameterMm: 25,
          gauge: '2,5mm²',
          wires: { phase: 1, neutral: 1, ground: 1, returnW: 0 },
        }),
      ],
    };

    const bom = computeCommercialBom(doc, 'all');
    const byKey = new Map(bom.map((i) => [i.key, i]));

    // 2 ceiling lights -> 2 octagonal boxes
    expect(byKey.get('box_octogonal_4x4')?.quantity).toBe(2);
    // 1 switch + 1 outlet -> 2 boxes 4x2 and 2 plates 4x2
    expect(byKey.get('box_embutir_4x2')?.quantity).toBe(2);
    expect(byKey.get('plate_espelho_4x2')?.quantity).toBe(2);
    // 1 wall junction box -> 1 box 4x4
    expect(byKey.get('box_embutir_4x4')?.quantity).toBe(1);
    // Protection: DPS (2 for bi), IDR (C2 has DR), main breaker, terminal breakers
    expect(byKey.get('prot_dps_275v_20ka')?.quantity).toBe(2);
    expect(bom.some((i) => i.name.includes('Interruptor Diferencial (IDR)'))).toBe(true);
    expect(bom.some((i) => i.name.includes('Disjuntor DIN 1P Curva B 10A'))).toBe(true);
    expect(bom.some((i) => i.name.includes('Disjuntor DIN 1P Curva B 16A'))).toBe(true);
    // Conduit & Cable rounded up to whole meters
    expect(byKey.get('cond_rigid_25')?.quantity).toBeGreaterThanOrEqual(4);
    expect(byKey.get('cable_2,5')?.quantity).toBeGreaterThanOrEqual(12);
  });

  it('computes R$ totals from stored unit prices and generates UTF-8 BOM budget CSV', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      projectName: 'Casa Centro',
      symbols: [
        normalizeSymbol({ id: 'l1', type: 'light_ceiling', x: 0, y: 0, circuit: 'C1', power: 100 }),
        normalizeSymbol({ id: 'l2', type: 'light_ceiling', x: 60, y: 0, circuit: 'C1', power: 100 }),
      ],
      unitPricesBrl: {
        box_octogonal_4x4: 5.5,
        prot_dps_275v_20ka: 40,
      },
    };

    const budget = computeProjectBudget(doc, 'all');
    // 2 octagonal boxes * 5.50 = 11.00; 2 DPS * 40.00 = 80.00 -> Total = 91.00
    expect(budget.totalBrl).toBeCloseTo(91, 2);
    expect(budget.pricedCount).toBe(2);
    expect(formatBrl(91)).toContain('91,00');

    const csv = buildBudgetCsvContent(doc, 'all');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('ORÇAMENTO ESTIMADO DE MATERIAIS ELÉTRICOS');
    expect(csv).toContain('"Caixa Octogonal de Teto 4×4""";un;2;5,50;11,00');
    expect(csv).toContain('TOTAL ESTIMADO;;;;;91,00');
  });
});
