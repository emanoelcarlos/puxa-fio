import { describe, expect, it } from 'vitest';
import { EMPTY_PROJECT_STATE, PIXELS_PER_METER } from '../constants/editor';
import { createDefaultExampleProject } from '../constants/exampleProject';
import { buildProjectDxfContent, DXF_LAYERS, parseDxfToWalls } from './dxf';
import { normalizeDimension, normalizeWall } from './normalize';

describe('DXF import and export utilities (PF-35)', () => {
  it('exports floor plan entities to valid ASCII DXF grouped by semantic layers', () => {
    const doc = {
      ...createDefaultExampleProject(),
      dimensions: [
        normalizeDimension({ id: 'd1', x1: 60, y1: 60, x2: 240, y2: 60, offsetPx: 18 }),
      ],
    };

    const dxf = buildProjectDxfContent(doc);
    expect(dxf).toContain('SECTION');
    expect(dxf).toContain('TABLES');
    expect(dxf).toContain('ENTITIES');
    expect(dxf).toContain('EOF');
    expect(dxf).toContain(DXF_LAYERS.WALLS);
    expect(dxf).toContain(DXF_LAYERS.LIGHTING);
    expect(dxf).toContain(DXF_LAYERS.OUTLETS);
    expect(dxf).toContain(DXF_LAYERS.CONDUITS);
    expect(dxf).toContain(DXF_LAYERS.TEXTS);
    expect(dxf).toContain(DXF_LAYERS.DIMENSIONS);
    expect(dxf).toContain('3,00 m');
  });

  it('imports LINE, closed LWPOLYLINE, and ARC entities from DXF and scales mm units to meters', () => {
    // 4000mm x 3000mm room as closed LWPOLYLINE + 1000mm ARC
    const sampleDxf = [
      '0', 'SECTION',
      '2', 'HEADER',
      '9', '$INSUNITS',
      '70', '4',
      '0', 'ENDSEC',
      '0', 'SECTION',
      '2', 'ENTITIES',
      '0', 'LWPOLYLINE',
      '8', 'ARQ_PAREDES',
      '70', '1',
      '10', '0', '20', '0',
      '10', '4000', '20', '0',
      '10', '4000', '20', '3000',
      '10', '0', '20', '3000',
      '0', 'LINE',
      '8', 'ARQ_PAREDES',
      '10', '2000', '20', '0',
      '11', '2000', '21', '3000',
      '0', 'ARC',
      '8', 'ARQ_PAREDES',
      '10', '0', '20', '0',
      '40', '1000',
      '50', '0', '51', '90',
      '0', 'ENDSEC',
      '0', 'EOF',
    ].join('\n');

    const walls = parseDxfToWalls(sampleDxf);
    // 4 segments from closed LWPOLYLINE + 1 LINE + >=6 segments from 90° ARC
    expect(walls.length).toBeGreaterThanOrEqual(11);

    // Check first wall length: 4000mm = 4.0m = 240px at 60px/m
    const firstLenM =
      Math.hypot(walls[0].x2 - walls[0].x1, walls[0].y2 - walls[0].y1) / PIXELS_PER_METER;
    expect(firstLenM).toBeCloseTo(4.0, 2);
  });

  it('round-trips walls cleanly between DXF export and import', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      walls: [
        normalizeWall({ id: 'w1', x1: 60, y1: 60, x2: 360, y2: 60 }), // 5.0 m
        normalizeWall({ id: 'w2', x1: 360, y1: 60, x2: 360, y2: 240 }), // 3.0 m
      ],
    };

    const dxf = buildProjectDxfContent(doc);
    const reimported = parseDxfToWalls(dxf);
    expect(reimported).toHaveLength(2);
    const len1 =
      Math.hypot(reimported[0].x2 - reimported[0].x1, reimported[0].y2 - reimported[0].y1) /
      PIXELS_PER_METER;
    const len2 =
      Math.hypot(reimported[1].x2 - reimported[1].x1, reimported[1].y2 - reimported[1].y1) /
      PIXELS_PER_METER;
    expect(len1).toBeCloseTo(5.0, 2);
    expect(len2).toBeCloseTo(3.0, 2);
  });
});
