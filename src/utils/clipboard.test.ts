import { describe, expect, it } from 'vitest';
import { EMPTY_PROJECT_STATE } from '../constants/editor';
import { extractSelectionPayload, pasteClipboardPayload } from './clipboard';
import { normalizeConduit, normalizeSymbol, normalizeText, normalizeWall } from './normalize';

describe('clipboard utilities', () => {
  it('copies selected elements and pastes offset clones with fresh IDs and preserved groups', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      symbols: [
        normalizeSymbol({ id: 's1', type: 'outlet_low', x: 100, y: 120, circuit: 'C2', power: 100 }),
        normalizeSymbol({ id: 's2', type: 'light_ceiling', x: 200, y: 120, circuit: 'C1', power: 100 }),
      ],
      walls: [normalizeWall({ id: 'w1', x1: 0, y1: 0, x2: 120, y2: 0 })],
      conduits: [normalizeConduit({ id: 'c1', x1: 10, y1: 10, x2: 90, y2: 10, cx: 50, cy: 30 })],
      texts: [normalizeText({ id: 't1', x: 150, y: 150, label: 'SALA' })],
      groups: [
        {
          id: 'g1',
          members: [
            { id: 's1', kind: 'symbol' as const },
            { id: 's2', kind: 'symbol' as const },
          ],
        },
      ],
    };

    const payload = extractSelectionPayload(doc, [
      { id: 's1', kind: 'symbol' },
      { id: 's2', kind: 'symbol' },
      { id: 'w1', kind: 'wall' },
      { id: 'c1', kind: 'conduit' },
      { id: 't1', kind: 'text' },
    ]);
    expect(payload).not.toBeNull();
    expect(payload?.groups).toHaveLength(1);

    const { nextDoc, newSelection } = pasteClipboardPayload(doc, payload!, 24);
    expect(nextDoc.symbols).toHaveLength(4);
    expect(nextDoc.walls).toHaveLength(2);
    expect(nextDoc.conduits).toHaveLength(2);
    expect(nextDoc.texts).toHaveLength(2);
    expect(nextDoc.groups).toHaveLength(2);
    expect(newSelection).toHaveLength(5);

    const clonedSym1 = nextDoc.symbols[2];
    expect(clonedSym1.id).not.toBe('s1');
    expect(clonedSym1.x).toBe(124);
    expect(clonedSym1.y).toBe(144);
    expect(clonedSym1.circuit).toBe('C2');

    const clonedConduit = nextDoc.conduits[1];
    expect(clonedConduit.x1).toBe(34);
    expect(clonedConduit.cx).toBe(74);
    expect(clonedConduit.cy).toBe(54);

    // Cloned group references the newly created symbol IDs, not the originals
    const clonedGroup = nextDoc.groups[1];
    expect(clonedGroup.members.map((m) => m.id)).toEqual([nextDoc.symbols[2].id, nextDoc.symbols[3].id]);
  });

  it('returns null when nothing valid is selected', () => {
    expect(extractSelectionPayload(EMPTY_PROJECT_STATE, [])).toBeNull();
    expect(extractSelectionPayload(EMPTY_PROJECT_STATE, [{ id: 'missing', kind: 'symbol' }])).toBeNull();
  });
});
