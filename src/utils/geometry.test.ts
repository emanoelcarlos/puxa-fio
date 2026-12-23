import { describe, expect, it } from 'vitest';
import { EMPTY_PROJECT_STATE, PIXELS_PER_METER } from '../constants/editor';
import type { WallItem } from '../types/project';
import {
  calibrateReferenceImageScale,
  computePinchTransform,
  computePolygonAreaM2,
  computePolygonPerimeterM,
  computeWallEndByLengthMeters,
  constrainToOrthoAngle,
  createRectPolygon,
  distToSegment,
  expandSelectionWithGroups,
  findNearestElectricalSymbol,
  findWallJunctionPoints,
  getAllLayeredItems,
  getConduitLabelPos,
  getDimensionLinePoints,
  getQuadraticBezierLength,
  getRotateHandlePos,
  getSymbolLabelText,
  getWallDoorCuts,
  getWallOffsetForSymbol,
  hitTestAnyConduitLabel,
  hitTestElements,
  hitTestSelectedHandle,
  isPointInPolygon,
  resizeWallLengthMeters,
  selectElementsInRect,
  snapPointToGrid,
  snapToNearestWall,
  snapToWallEndpointOrEdge,
  syncConduitsForMovedSymbols,
} from './geometry';
import {
  normalizeConduit,
  normalizeDimension,
  normalizeSymbol,
  normalizeText,
  normalizeWall,
} from './normalize';

describe('geometry utilities', () => {
  it('snaps points to the configured grid step when enabled', () => {
    const stepM = 0.5; // 30 px at 60 px/m
    expect(snapPointToGrid({ x: 44, y: 76 }, stepM, true)).toEqual({ x: 30, y: 90 });
    expect(snapPointToGrid({ x: 44, y: 76 }, stepM, false)).toEqual({ x: 44, y: 76 });
  });

  it('computes distance from point to line segment', () => {
    expect(distToSegment(5, 3, 0, 0, 10, 0)).toBe(3);
    expect(distToSegment(14, 3, 0, 0, 10, 0)).toBe(5);
  });

  it('snaps to nearest wall and offsets mounted symbols outside the wall face', () => {
    const walls: WallItem[] = [
      normalizeWall({ id: 'w1', x1: 0, y1: 100, x2: 300, y2: 100, thickness: 8 }),
    ];

    const snap = snapToNearestWall(walls, 150, 106, 20);
    expect(snap).not.toBeNull();
    expect(snap?.x).toBe(150);
    expect(snap?.y).toBe(100);
    expect(snap?.rotation).toBe(0);

    const adjusted = getWallOffsetForSymbol('outlet_low', snap!, 150, 112);
    expect(adjusted.y).toBeCloseTo(104.5, 1);
  });

  it('formats symbol labels according to NBR conventions', () => {
    const ac = normalizeSymbol({ type: 'ac_point', circuit: 'C4', power: 1500 });
    expect(getSymbolLabelText(ac)).toBe('AC C4 1500VA');

    const standardOutlet = normalizeSymbol({
      type: 'outlet_low',
      circuit: 'C2',
      power: 100,
    });
    expect(getSymbolLabelText(standardOutlet)).toBe('C2');

    const door = normalizeSymbol({ type: 'door' });
    expect(getSymbolLabelText(door)).toBe('');
  });

  it('creates wall cuts for windows and keeps doors open at any rotation angle without cutting adjacent corner walls', () => {
    const wall = normalizeWall({ id: 'w1', x1: 0, y1: 0, x2: 300, y2: 0 });
    const cornerWall = normalizeWall({ id: 'w2', x1: 140, y1: 0, x2: 140, y2: 200 });
    const win = normalizeSymbol({
      type: 'window',
      x: 150,
      y: 0,
      rotation: 0,
      widthMeters: 1.0,
    });

    const cuts = getWallDoorCuts(wall, [win], 0.7);
    expect(cuts).toEqual([[150 - PIXELS_PER_METER / 2, 150 + PIXELS_PER_METER / 2]]);

    // Door at 45°, 90°, 135°, 270° must still keep the wall open matching its width in meters
    const leafPx = 0.9 * PIXELS_PER_METER;
    for (const rot of [0, 45, 90, 135, 180, 270, 315]) {
      const door = normalizeSymbol({ type: 'door', x: 150, y: 0, rotation: rot, widthMeters: 0.9 });
      const doorCuts = getWallDoorCuts(wall, [door], 0.7, [wall, cornerWall]);
      expect(doorCuts).toHaveLength(1);
      expect(doorCuts[0][1] - doorCuts[0][0]).toBeCloseTo(leafPx, 5);

      // Adjacent vertical corner wall 10px away must not be cut
      expect(getWallDoorCuts(cornerWall, [door], 0.7, [wall, cornerWall])).toEqual([]);
    }
  });

  it('orders layered items by zIndex and hit-tests topmost elements first', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      walls: [normalizeWall({ id: 'w1', x1: 0, y1: 100, x2: 200, y2: 100, zIndex: 10 })],
      symbols: [normalizeSymbol({ id: 's1', type: 'light_ceiling', x: 100, y: 100, zIndex: 30 })],
      conduits: [normalizeConduit({ id: 'c1', x1: 0, y1: 0, x2: 50, y2: 50, cx: 25, cy: 10, zIndex: 20 })],
      texts: [normalizeText({ id: 't1', x: 250, y: 250, label: 'HALL', zIndex: 40 })],
    };

    const ordered = getAllLayeredItems(doc);
    expect(ordered.map((e) => e.item.id)).toEqual(['w1', 'c1', 's1', 't1']);

    // Symbol sits on top of wall at (100, 100)
    expect(hitTestElements(doc, { x: 102, y: 102 })).toEqual({ id: 's1', kind: 'symbol' });
    expect(hitTestElements(doc, { x: 250, y: 250 })).toEqual({ id: 't1', kind: 'text' });
    expect(hitTestElements(doc, { x: 500, y: 500 })).toBeNull();
  });

  it('hit-tests selected rotation and conduit curve handles and expands group selections', () => {
    const sym = normalizeSymbol({ id: 's1', type: 'light_ceiling', x: 100, y: 100, rotation: 0 });
    const sym2 = normalizeSymbol({ id: 's2', type: 'outlet_low', x: 160, y: 100 });
    const cond = normalizeConduit({ id: 'c1', x1: 10, y1: 10, x2: 110, y2: 10, cx: 60, cy: 40 });
    const doc = {
      ...EMPTY_PROJECT_STATE,
      symbols: [sym, sym2],
      conduits: [cond],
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

    const rh = getRotateHandlePos(sym, doc.globalSymbolScale);
    expect(hitTestSelectedHandle(doc, [{ id: 's1', kind: 'symbol' }], rh)).toEqual({
      type: 'rotate',
      symbolId: 's1',
    });

    expect(hitTestSelectedHandle(doc, [{ id: 'c1', kind: 'conduit' }], { x: 60, y: 40 })).toEqual({
      type: 'conduit-control',
      conduitId: 'c1',
    });

    const labelPos = getConduitLabelPos(cond)!;
    expect(
      hitTestSelectedHandle(doc, [{ id: 'c1', kind: 'conduit' }], {
        x: labelPos.x + 4,
        y: labelPos.y - 4,
      })
    ).toEqual({
      type: 'conduit-label',
      conduitId: 'c1',
    });

    expect(
      hitTestAnyConduitLabel(doc, { x: labelPos.x + 4, y: labelPos.y - 4 })?.id
    ).toBe('c1');

    expect(expandSelectionWithGroups(doc, { id: 's1', kind: 'symbol' })).toEqual([
      { id: 's1', kind: 'symbol' },
      { id: 's2', kind: 'symbol' },
    ]);
  });

  it('hit-tests doors across their leaf, swing arc, and doorway opening and windows across their full width', () => {
    const wall = normalizeWall({ id: 'w1', x1: 0, y1: 100, x2: 400, y2: 100 });
    const door = normalizeSymbol({
      id: 'd1',
      type: 'door',
      x: 100,
      y: 100,
      rotation: 0,
      widthMeters: 0.8, // 48px
    });
    const win = normalizeSymbol({
      id: 'win1',
      type: 'window',
      x: 260,
      y: 100,
      rotation: 0,
      widthMeters: 1.4, // 84px => halfW = 42px
    });
    const doc = {
      ...EMPTY_PROJECT_STATE,
      walls: [wall],
      symbols: [door, win],
    };

    // Door leaf tip (0, -48) and arc/interior (+30, -30) and threshold (+40, 0)
    expect(hitTestElements(doc, { x: 100, y: 54 })).toEqual({ id: 'd1', kind: 'symbol' });
    expect(hitTestElements(doc, { x: 130, y: 70 })).toEqual({ id: 'd1', kind: 'symbol' });
    expect(hitTestElements(doc, { x: 140, y: 100 })).toEqual({ id: 'd1', kind: 'symbol' });
    // Far outside the door swing hits the wall instead
    expect(hitTestElements(doc, { x: 60, y: 100 })).toEqual({ id: 'w1', kind: 'wall' });

    // Window edge (+38px from center) selects the window instead of the wall
    expect(hitTestElements(doc, { x: 298, y: 100 })).toEqual({ id: 'win1', kind: 'symbol' });
  });

  it('constrains angles to 45/90-degree increments and resizes wall length in meters along its axis', () => {
    const nearlyHorizontal = constrainToOrthoAngle({ x: 0, y: 0 }, { x: 100, y: 12 });
    expect(nearlyHorizontal.y).toBeCloseTo(0, 5);
    expect(nearlyHorizontal.x).toBeGreaterThan(100);

    const nearlyDiagonal = constrainToOrthoAngle({ x: 10, y: 10 }, { x: 110, y: 95 });
    expect(nearlyDiagonal.x - 10).toBeCloseTo(nearlyDiagonal.y - 10, 5);

    const wall = normalizeWall({ id: 'w1', x1: 60, y1: 60, x2: 180, y2: 60 });
    const resized = resizeWallLengthMeters(wall, 3.5);
    expect(resized.x2).toBeCloseTo(60 + 3.5 * PIXELS_PER_METER, 5);
    expect(resized.y2).toBeCloseTo(60, 5);
  });

  it('computes accurate arc length for straight and curved quadratic Bezier conduits', () => {
    // Straight 3-4-5 segment => exact length 50
    expect(getQuadraticBezierLength(0, 0, 15, 20, 30, 40)).toBeCloseTo(50, 4);
    // Curved conduit has arc length strictly greater than chord length (100)
    const curved = getQuadraticBezierLength(0, 0, 50, 60, 100, 0);
    expect(curved).toBeGreaterThan(115);
    expect(curved).toBeLessThan(125);
  });

  it('snaps conduit endpoints to nearest electrical symbol and updates attached conduits when symbols move', () => {
    const door = normalizeSymbol({ id: 'd1', type: 'door', x: 100, y: 100 });
    const light = normalizeSymbol({ id: 'l1', type: 'light_ceiling', x: 110, y: 100 });
    const outlet = normalizeSymbol({ id: 'o1', type: 'outlet_low', x: 250, y: 100 });

    // Ignores architectural door even when closer, snaps to electrical light
    expect(findNearestElectricalSymbol([door, light, outlet], { x: 103, y: 100 })?.id).toBe('l1');
    expect(findNearestElectricalSymbol([door, light, outlet], { x: 400, y: 400 })).toBeNull();

    const conduit = normalizeConduit({
      id: 'c1',
      x1: 110,
      y1: 100,
      x2: 250,
      y2: 100,
      cx: 180,
      cy: 80,
      startSymbolId: 'l1',
      endSymbolId: 'o1',
    });

    const movedLight = { ...light, x: 130, y: 120 };
    const synced = syncConduitsForMovedSymbols(
      [conduit],
      [light, outlet],
      [movedLight, outlet],
      new Set(['l1'])
    );

    expect(synced[0].x1).toBe(130);
    expect(synced[0].y1).toBe(120);
    expect(synced[0].x2).toBe(250);
    expect(synced[0].y2).toBe(100);
    expect(synced[0].cx).toBe(190);
    expect(synced[0].cy).toBe(90);
  });

  it('skips hidden layers during hit-testing when layerVisibility disables them', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      layerVisibility: {
        ...EMPTY_PROJECT_STATE.layerVisibility,
        lighting: false,
        conduits: false,
      },
      symbols: [
        normalizeSymbol({ id: 'l1', type: 'light_ceiling', x: 100, y: 100 }),
        normalizeSymbol({ id: 'o1', type: 'outlet_low', x: 200, y: 100 }),
      ],
      conduits: [
        normalizeConduit({ id: 'c1', x1: 100, y1: 100, x2: 200, y2: 100, cx: 150, cy: 100 }),
      ],
    };

    expect(hitTestElements(doc, { x: 100, y: 100 })).toBeNull();
    expect(hitTestElements(doc, { x: 150, y: 100 })).toBeNull();
    expect(hitTestElements(doc, { x: 200, y: 100 })).toEqual({ id: 'o1', kind: 'symbol' });
  });

  it('calibrates reference image scale from 2 known points while anchoring p1', () => {
    const img = {
      id: 'img1',
      src: 'data:image/png;base64,abc',
      x: 100,
      y: 80,
      width: 400,
      height: 300,
      opacity: 0.65,
      locked: false,
      zIndex: 0,
    };

    // Measured 120px (2m at 60px/m), real distance is 4m -> factor = 2
    const scaled = calibrateReferenceImageScale(img, { x: 150, y: 100 }, { x: 270, y: 100 }, 4);
    expect(scaled).not.toBeNull();
    expect(scaled!.width).toBeCloseTo(800, 4);
    expect(scaled!.height).toBeCloseTo(600, 4);
    // Anchored around p1=(150, 100): x = 150 + (100 - 150) * 2 = 50, y = 100 + (80 - 100) * 2 = 60
    expect(scaled!.x).toBeCloseTo(50, 4);
    expect(scaled!.y).toBeCloseTo(60, 4);

    // Rejects invalid distances
    expect(calibrateReferenceImageScale(img, { x: 100, y: 100 }, { x: 100, y: 100 }, 3)).toBeNull();
    expect(calibrateReferenceImageScale(img, { x: 100, y: 100 }, { x: 200, y: 100 }, 0)).toBeNull();
  });

  it('selects symbols, walls, conduits, texts, and groups inside a marquee rectangle while respecting layer visibility', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      walls: [
        normalizeWall({ id: 'w_in', x1: 50, y1: 120, x2: 260, y2: 120 }), // crosses rect horizontally
        normalizeWall({ id: 'w_out', x1: 400, y1: 400, x2: 500, y2: 400 }),
      ],
      conduits: [
        normalizeConduit({ id: 'c_in', x1: 90, y1: 90, x2: 210, y2: 90, cx: 150, cy: 140 }),
        normalizeConduit({ id: 'c_out', x1: 400, y1: 10, x2: 500, y2: 10, cx: 450, cy: 20 }),
      ],
      symbols: [
        normalizeSymbol({ id: 's_in', type: 'light_ceiling', x: 140, y: 150 }),
        normalizeSymbol({ id: 's_grp', type: 'outlet_low', x: 350, y: 350 }), // outside rect, grouped with s_in
        normalizeSymbol({ id: 's_out', type: 'outlet_mid', x: 450, y: 450 }),
      ],
      texts: [normalizeText({ id: 't_in', x: 160, y: 180, label: 'SALA' })],
      images: [
        {
          id: 'img_locked',
          src: 'data:image/png;base64,a',
          x: 110,
          y: 110,
          width: 40,
          height: 40,
          opacity: 0.5,
          locked: true,
        },
        {
          id: 'img_bg',
          src: 'data:image/png;base64,b',
          x: 0,
          y: 0,
          width: 600,
          height: 600,
          opacity: 0.5,
          locked: false,
        },
      ],
      groups: [
        {
          id: 'g1',
          members: [
            { id: 's_in', kind: 'symbol' as const },
            { id: 's_grp', kind: 'symbol' as const },
          ],
        },
      ],
    };

    // Drag reversed (bottom-right to top-left)
    const selected = selectElementsInRect(doc, { x: 220, y: 210 }, { x: 100, y: 100 });
    expect(selected).toEqual(
      expect.arrayContaining([
        { id: 'w_in', kind: 'wall' },
        { id: 'c_in', kind: 'conduit' },
        { id: 's_in', kind: 'symbol' },
        { id: 's_grp', kind: 'symbol' },
        { id: 't_in', kind: 'text' },
      ])
    );
    expect(selected).not.toContainEqual({ id: 'w_out', kind: 'wall' });
    expect(selected).not.toContainEqual({ id: 'c_out', kind: 'conduit' });
    expect(selected).not.toContainEqual({ id: 's_out', kind: 'symbol' });
    expect(selected).not.toContainEqual({ id: 'img_locked', kind: 'image' });
    expect(selected).not.toContainEqual({ id: 'img_bg', kind: 'image' });

    // Respects hidden layers
    const hiddenWalls = selectElementsInRect(
      {
        ...doc,
        layerVisibility: { ...doc.layerVisibility, architecture: false, conduits: false },
      },
      { x: 100, y: 100 },
      { x: 220, y: 210 }
    );
    expect(hiddenWalls).not.toContainEqual({ id: 'w_in', kind: 'wall' });
    expect(hiddenWalls).not.toContainEqual({ id: 'c_in', kind: 'conduit' });
    expect(hiddenWalls).toContainEqual({ id: 's_in', kind: 'symbol' });
  });

  it('excludes locked elements from marquee selection and handle hit-testing', () => {
    const lockedSym = normalizeSymbol({
      id: 's_locked',
      type: 'light_ceiling',
      x: 140,
      y: 140,
      locked: true,
    });
    const freeSym = normalizeSymbol({
      id: 's_free',
      type: 'outlet_low',
      x: 180,
      y: 140,
      locked: false,
    });
    const lockedWall = normalizeWall({
      id: 'w_locked',
      x1: 120,
      y1: 120,
      x2: 200,
      y2: 120,
      locked: true,
    });
    const lockedConduit = normalizeConduit({
      id: 'c_locked',
      x1: 120,
      y1: 160,
      x2: 200,
      y2: 160,
      cx: 160,
      cy: 150,
      locked: true,
    });
    const lockedText = normalizeText({
      id: 't_locked',
      x: 160,
      y: 180,
      label: 'SALA',
      locked: true,
    });

    const doc = {
      ...EMPTY_PROJECT_STATE,
      symbols: [lockedSym, freeSym],
      walls: [lockedWall],
      conduits: [lockedConduit],
      texts: [lockedText],
    };

    const marquee = selectElementsInRect(doc, { x: 100, y: 100 }, { x: 220, y: 200 });
    expect(marquee).toEqual([{ id: 's_free', kind: 'symbol' }]);

    const rh = getRotateHandlePos(lockedSym, doc.globalSymbolScale);
    expect(
      hitTestSelectedHandle(
        doc,
        [
          { id: 's_locked', kind: 'symbol' },
          { id: 'w_locked', kind: 'wall' },
          { id: 'c_locked', kind: 'conduit' },
        ],
        rh
      )
    ).toBeNull();
    expect(hitTestSelectedHandle(doc, [{ id: 'w_locked', kind: 'wall' }], { x: 120, y: 120 })).toBeNull();
    expect(
      hitTestSelectedHandle(doc, [{ id: 'c_locked', kind: 'conduit' }], { x: 160, y: 150 })
    ).toBeNull();
  });

  it('computes polygon area, perimeter, and point-in-polygon containment with wall tolerance (PF-26)', () => {
    const poly = createRectPolygon(180, 120, 4, 3);
    expect(computePolygonAreaM2(poly)).toBeCloseTo(12, 3);
    expect(computePolygonPerimeterM(poly)).toBeCloseTo(14, 3);

    // Center inside
    expect(isPointInPolygon(180, 120, poly)).toBe(true);
    // Slightly outside wall boundary within 14px tolerance (e.g. outlet mounted on wall edge)
    expect(isPointInPolygon(180 + 2 * PIXELS_PER_METER + 5, 120, poly)).toBe(true);
    // Clearly outside
    expect(isPointInPolygon(180 + 2 * PIXELS_PER_METER + 40, 120, poly)).toBe(false);
  });

  it('computes dimension line geometry, hit-tests dimension body/handles, respects visibility, and supports marquee (PF-31)', () => {
    const dim = normalizeDimension({
      id: 'dim_1',
      x1: 60,
      y1: 100,
      x2: 240,
      y2: 100,
      offsetPx: 20,
    });
    const geom = getDimensionLinePoints(dim);
    expect(geom.lengthMeters).toBeCloseTo(3.0, 4);
    expect(geom.a).toEqual({ x: 60, y: 120 });
    expect(geom.b).toEqual({ x: 240, y: 120 });

    const doc = {
      ...EMPTY_PROJECT_STATE,
      dimensions: [dim],
    };

    // Hit test along offset dimension line
    expect(hitTestElements(doc, { x: 150, y: 120 })).toEqual({ id: 'dim_1', kind: 'dimension' });
    // Handle hit test on endpoints
    expect(
      hitTestSelectedHandle(doc, [{ id: 'dim_1', kind: 'dimension' }], { x: 60, y: 100 })
    ).toEqual({ type: 'dim-p1', dimId: 'dim_1' });
    expect(
      hitTestSelectedHandle(doc, [{ id: 'dim_1', kind: 'dimension' }], { x: 240, y: 120 })
    ).toEqual({ type: 'dim-p2', dimId: 'dim_1' });

    // Marquee selection finds dimension
    expect(selectElementsInRect(doc, { x: 100, y: 110 }, { x: 200, y: 130 })).toEqual([
      { id: 'dim_1', kind: 'dimension' },
    ]);

    // Hidden dimensions layer skips hit-test
    const hiddenDoc = {
      ...doc,
      layerVisibility: { ...doc.layerVisibility, dimensions: false },
    };
    expect(hitTestElements(hiddenDoc, { x: 150, y: 120 })).toBeNull();
  });

  it('computes exact wall endpoints from numeric length, snaps to L/T wall junctions, and detects junctions (PF-32)', () => {
    // 3.5m along +X at 60px/m = 210px
    const end = computeWallEndByLengthMeters({ x: 100, y: 100 }, { x: 250, y: 100 }, 3.5);
    expect(end).toEqual({ x: 310, y: 100 });

    const w1 = normalizeWall({ id: 'w1', x1: 60, y1: 60, x2: 300, y2: 60 });
    const w2 = normalizeWall({ id: 'w2', x1: 300, y1: 60, x2: 300, y2: 240 });
    const w3 = normalizeWall({ id: 'w3', x1: 180, y1: 60, x2: 180, y2: 180 });

    // Snaps to wall endpoint (L corner)
    expect(snapToWallEndpointOrEdge([w1], { x: 294, y: 65 })).toEqual({ x: 300, y: 60 });
    // Snaps to wall edge (T junction)
    expect(snapToWallEndpointOrEdge([w1], { x: 180, y: 66 })).toEqual({ x: 180, y: 60 });

    // Detects both L corner at (300,60) and T junction at (180,60)
    const junctions = findWallJunctionPoints([w1, w2, w3]);
    expect(junctions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ x: 300, y: 60 }),
        expect.objectContaining({ x: 180, y: 60 }),
      ])
    );
  });

  it('computes pinch-to-zoom centered on midpoint and 2-finger pan transforms (PF-34)', () => {
    const baseView = { scale: 1, offsetX: 0, offsetY: 0 };

    // 2x pinch spread centered around (200, 150)
    const zoomed = computePinchTransform(
      baseView,
      { x: 150, y: 150 },
      { x: 250, y: 150 },
      { x: 100, y: 150 },
      { x: 300, y: 150 }
    );
    expect(zoomed.scale).toBeCloseTo(2, 4);
    // Midpoint world (200, 150) stays pinned at screen (200, 150): offset = 200 - 200*2 = -200
    expect(zoomed.offsetX).toBeCloseTo(-200, 4);
    expect(zoomed.offsetY).toBeCloseTo(-150, 4);

    // Pure 2-finger pan by (+40, -25) keeping distance constant
    const panned = computePinchTransform(
      baseView,
      { x: 100, y: 100 },
      { x: 200, y: 100 },
      { x: 140, y: 75 },
      { x: 240, y: 75 }
    );
    expect(panned.scale).toBeCloseTo(1, 4);
    expect(panned.offsetX).toBeCloseTo(40, 4);
    expect(panned.offsetY).toBeCloseTo(-25, 4);
  });
});
