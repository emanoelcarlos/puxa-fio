import { describe, expect, it } from 'vitest';
import {
  getDefaultSectionsForSwitch,
  isMultiSwitchSymbol,
  isOutletSymbol,
  normalizeConduit,
  normalizeProjectDocument,
  normalizeSymbol,
  normalizeText,
  normalizeWall,
} from './normalize';

describe('normalize utilities', () => {
  it('identifies outlet and multi-switch symbol types', () => {
    expect(isOutletSymbol('outlet_low')).toBe(true);
    expect(isOutletSymbol('outlet_tue')).toBe(true);
    expect(isOutletSymbol('ac_point')).toBe(false);

    expect(isMultiSwitchSymbol('switch_simple')).toBe(true);
    expect(isMultiSwitchSymbol('switch_triple')).toBe(true);
    expect(isMultiSwitchSymbol('dimmer')).toBe(false);
  });

  it('returns default sections for each switch type', () => {
    expect(getDefaultSectionsForSwitch('switch_simple')).toEqual(['simple']);
    expect(getDefaultSectionsForSwitch('switch_bipolar')).toEqual(['bipolar']);
    expect(getDefaultSectionsForSwitch('switch_parallel')).toEqual(['parallel']);
    expect(getDefaultSectionsForSwitch('switch_inter')).toEqual(['inter']);
    expect(getDefaultSectionsForSwitch('switch_double')).toEqual(['simple', 'simple']);
    expect(getDefaultSectionsForSwitch('switch_triple')).toEqual(['simple', 'simple', 'simple']);
  });

  it('normalizes legacy outlet data points into internet_point with LOG tag', () => {
    const sym = normalizeSymbol({
      type: 'outlet_low',
      circuit: 'LOG1',
      x: 100,
      y: 200,
      angle: 90,
    });

    expect(sym.type).toBe('internet_point');
    expect(sym.customTag).toBe('LOG');
    expect(sym.rotation).toBe(90);
    expect(sym.scale).toBe(1);
    expect(sym.flipX).toBe(false);
    expect(sym.flipY).toBe(false);
  });

  it('populates outletCount and outletHeight for outlets', () => {
    const duplex = normalizeSymbol({ type: 'outlet_double' });
    const high = normalizeSymbol({ type: 'outlet_high' });

    expect(duplex.outletCount).toBe(2);
    expect(duplex.outletHeight).toBe('low');
    expect(high.outletCount).toBe(1);
    expect(high.outletHeight).toBe('high');
  });

  it('normalizes walls, conduits, and room texts with safe defaults', () => {
    const wall = normalizeWall({ x1: 0, y1: 0, x2: 120, y2: 0, stroke: '#111' });
    expect(wall.thickness).toBe(8);
    expect(wall.color).toBe('#111');

    const conduit = normalizeConduit({
      x1: 0,
      y1: 0,
      x2: 60,
      y2: 60,
      wires: { phase: 1, neutral: 1, ground: 0, returnW: 2 },
    });
    expect(conduit.style).toBe('ceiling');
    expect(conduit.wires).toEqual({ phase: 1, neutral: 1, ground: 0, returnW: 2 });

    const text = normalizeText({ text: 'kitchen', x: 50, y: 80 });
    expect(text.label).toBe('KITCHEN');
    expect(text.fontSize).toBe(11);
  });

  it('normalizes a partial project document', () => {
    const doc = normalizeProjectDocument({
      projectName: 'Studio',
      walls: [{ id: 'w1', x1: 0, y1: 0, x2: 60, y2: 0, thickness: 8, color: '' }],
    });

    expect(doc.projectName).toBe('Studio');
    expect(doc.walls).toHaveLength(1);
    expect(doc.symbols).toEqual([]);
    expect(doc.conduits).toEqual([]);
    expect(doc.texts).toEqual([]);
  });
});
