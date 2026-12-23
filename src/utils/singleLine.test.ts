import { describe, expect, it } from 'vitest';
import { EMPTY_PROJECT_STATE } from '../constants/editor';
import { normalizeSymbol } from './normalize';
import { buildSingleLineModel, buildSingleLineSvgMarkup } from './singleLine';

describe('singleLine QDC diagram generator (PF-29)', () => {
  it('separates direct circuits and DR-protected circuits under an IDR sub-busbar and generates SVG', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      projectName: 'Residência Teste',
      supplySystem: 'bi' as const,
      circuitVoltages: { C3: 220 as const },
      circuitMeta: {
        C1: { description: 'Iluminação Social', curve: 'B' as const, poles: 1 as const, drProtected: false },
        C2: { description: 'Tomadas Cozinha', curve: 'B' as const, poles: 1 as const, drProtected: true },
        C3: { description: 'Chuveiro Suíte', curve: 'B' as const, poles: 2 as const, drProtected: true },
      },
      symbols: [
        normalizeSymbol({ id: 'l1', type: 'light_ceiling', x: 0, y: 0, circuit: 'C1', power: 500 }),
        normalizeSymbol({ id: 'o1', type: 'outlet_mid', x: 60, y: 0, circuit: 'C2', power: 1200 }),
        normalizeSymbol({ id: 'sh1', type: 'outlet_tue', x: 120, y: 0, circuit: 'C3', power: 5500 }),
      ],
    };

    const model = buildSingleLineModel(doc, 'all');
    expect(model.supplySystem).toBe('bi');
    expect(model.dpsCount).toBe(2);
    expect(model.directCircuits.map((c) => c.key)).toEqual(['C1']);
    expect(model.drCircuits.map((c) => c.key)).toEqual(['C2', 'C3']);
    expect(model.idrAmps).toBeGreaterThanOrEqual(model.mainBreakerAmps);

    const svg = buildSingleLineSvgMarkup(doc, 'all');
    expect(svg).toContain('DIAGRAMA UNIFILAR — QDC (Residência Teste)');
    expect(svg).toContain(`DG 2P ${model.mainBreakerAmps}A`);
    expect(svg).toContain('DPS');
    expect(svg).toContain('BEP / PE');
    expect(svg).toContain(`IDR ${model.idrAmps}A`);
    expect(svg).toContain('Iluminação Social');
    expect(svg).toContain('Tomadas Cozinha');
    expect(svg).toContain('Chuveiro Suíte');
    expect(svg).toContain('2P B25A');
  });
});
