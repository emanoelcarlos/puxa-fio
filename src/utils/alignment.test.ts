import { describe, expect, it } from 'vitest';
import { EMPTY_PROJECT_STATE } from '../constants/editor';
import { alignOrDistributeSelection, computeSmartGuides } from './alignment';
import { normalizeConduit, normalizeSymbol } from './normalize';

describe('alignment and smart guides utilities', () => {
  it('aligns and distributes selected elements and syncs attached conduits', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      symbols: [
        normalizeSymbol({ id: 's1', type: 'light_ceiling', x: 100, y: 100 }),
        normalizeSymbol({ id: 's2', type: 'light_ceiling', x: 140, y: 200 }),
        normalizeSymbol({ id: 's3', type: 'light_ceiling', x: 300, y: 160 }),
      ],
      conduits: [
        normalizeConduit({
          id: 'c1',
          x1: 140,
          y1: 200,
          x2: 300,
          y2: 160,
          cx: 220,
          cy: 180,
          startSymbolId: 's2',
          endSymbolId: 's3',
        }),
      ],
    };

    const sel = [
      { id: 's1', kind: 'symbol' as const },
      { id: 's2', kind: 'symbol' as const },
      { id: 's3', kind: 'symbol' as const },
    ];

    // Align top => all y become 100
    const alignedTop = alignOrDistributeSelection(doc, sel, 'top');
    expect(alignedTop.symbols.map((s) => s.y)).toEqual([100, 100, 100]);
    expect(alignedTop.conduits[0].y1).toBe(100);
    expect(alignedTop.conduits[0].y2).toBe(100);

    // Distribute horizontally => x becomes 100, 200, 300
    const distributed = alignOrDistributeSelection(doc, sel, 'distribute-x');
    expect(distributed.symbols.map((s) => s.x)).toEqual([100, 200, 300]);
    expect(distributed.conduits[0].x1).toBe(200);
  });

  it('snaps dragged elements to nearby aligned symbols and emits smart guide lines', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      symbols: [
        normalizeSymbol({ id: 's1', type: 'light_ceiling', x: 100, y: 100 }),
        normalizeSymbol({ id: 's2', type: 'light_ceiling', x: 250, y: 200 }),
      ],
    };

    // Moving s1 from (100,100) by (+147, +98) => proposed (247, 198), within 6px of s2 (250, 200)
    const snapped = computeSmartGuides(doc, [{ id: 's1', kind: 'symbol' }], 147, 98, 6);
    expect(snapped.dx).toBe(150);
    expect(snapped.dy).toBe(100);
    expect(snapped.guides).toHaveLength(2);
    expect(snapped.guides.map((g) => g.axis).sort()).toEqual(['x', 'y']);
  });
});
