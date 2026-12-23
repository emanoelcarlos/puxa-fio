import { PIXELS_PER_METER } from '../constants/editor';
import { SYMBOL_CATALOG } from '../constants/symbolCatalog';
import type { DragHandle, LayeredItem, Point2D } from '../types/editor';
import type {
  ConduitItem,
  DimensionItem,
  LayerVisibility,
  ProjectDocument,
  ReferenceImageItem,
  SelectionRef,
  SymbolItem,
  WallItem,
} from '../types/project';
import { isOutletSymbol } from './normalize';

export interface WallSnapResult {
  x: number;
  y: number;
  rotation: number;
  nx: number;
  ny: number;
  thickness: number;
}

const SKIP_LABEL_CIRCUITS = new Set([
  'QDC',
  'QGLF',
  'MED',
  'LOG',
  'TV',
  'TEL',
  'INT',
  'PE',
  'DR',
  'DPS',
]);

const WALL_MOUNTED_SYMBOLS = new Set([
  'outlet_low',
  'outlet_mid',
  'outlet_high',
  'outlet_double',
  'outlet_triple',
  'outlet_tue',
  'ac_point',
  'internet_point',
  'tv_point',
  'tel_ext',
  'tel_int',
  'light_wall',
  'switch_outlet',
]);

const FLUSH_WALL_SYMBOLS = new Set([
  'switch_simple',
  'switch_bipolar',
  'switch_parallel',
  'switch_inter',
  'switch_double',
  'switch_triple',
  'push_minuteria',
  'push_bell',
  'sensor_presence',
  'dimmer',
  'qdc',
  'qdc_aparente',
  'qglf_embutido',
  'qglf_aparente',
  'box_wall',
  'bell_siren',
  'intercom',
]);

export const CEILING_OR_FLOOR_SYMBOLS = new Set([
  'light_ceiling',
  'light_recessed',
  'light_tubular',
  'light_tubular_emb',
  'box_ceiling',
  'outlet_floor',
  'box_floor',
]);

export function getSymbolScale(symbol: SymbolItem, globalScale = 0.7): number {
  return (globalScale || 0.7) * (symbol.scale || 1.0);
}

export function getSymbolLabelText(symbol: SymbolItem): string {
  const meta = SYMBOL_CATALOG[symbol.type];
  if (!meta || meta.isArch) return '';

  const labels: string[] = [];
  if (symbol.type === 'ac_point') labels.push('AC');
  if (symbol.type === 'outlet_tue') labels.push('TUE');
  if (symbol.type === 'light_emergency') labels.push('LE');
  if (symbol.type === 'sensor_presence') labels.push('SP');
  if (symbol.type === 'internet_point') {
    const tag = (symbol.customTag !== undefined ? symbol.customTag : 'LOG').trim();
    if (tag) labels.push(tag);
  }
  if (symbol.type === 'tv_point') labels.push('TV');
  if (symbol.circuit && !SKIP_LABEL_CIRCUITS.has(symbol.circuit)) {
    labels.push(symbol.circuit);
  }
  if (symbol.command) labels.push(symbol.command);
  if (
    symbol.power &&
    symbol.power > 0 &&
    !(
      isOutletSymbol(symbol.type) &&
      symbol.power === (symbol.outletCount || 1) * 100 &&
      symbol.type !== 'outlet_tue' &&
      symbol.type !== 'ac_point'
    )
  ) {
    labels.push(`${symbol.power}VA`);
  }

  return labels.join(' ');
}

export function getSymbolLabelPos(symbol: SymbolItem, globalScale: number): Point2D | null {
  const text = getSymbolLabelText(symbol);
  if (!text) return null;
  const sc = getSymbolScale(symbol, globalScale);
  return {
    x: symbol.x + 17 * sc + 3 + (symbol.labelOffsetX || 0),
    y: symbol.y - 4 + (symbol.labelOffsetY || 0),
  };
}

export interface LabelBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function getSymbolLabelBounds(symbol: SymbolItem, globalScale: number): LabelBounds | null {
  const text = getSymbolLabelText(symbol);
  const pos = getSymbolLabelPos(symbol, globalScale);
  if (!text || !pos) return null;

  // Approximate monospace glyph width at 10px JetBrains Mono (~6.2px/char).
  const width = Math.max(18, text.length * 6.2);
  return {
    x: pos.x - 4,
    y: pos.y - 12,
    width: width + 8,
    height: 16,
  };
}

export function hitTestSymbolLabel(
  symbol: SymbolItem,
  worldPt: Point2D,
  globalScale: number
): boolean {
  const bounds = getSymbolLabelBounds(symbol, globalScale);
  if (!bounds) return false;
  return (
    worldPt.x >= bounds.x &&
    worldPt.x <= bounds.x + bounds.width &&
    worldPt.y >= bounds.y &&
    worldPt.y <= bounds.y + bounds.height
  );
}

export function getConduitLabelPos(conduit: ConduitItem): Point2D | null {
  const text = (conduit.circuit || '').trim();
  if (!text) return null;
  const mx = 0.25 * conduit.x1 + 0.5 * conduit.cx + 0.25 * conduit.x2;
  const my = 0.25 * conduit.y1 + 0.5 * conduit.cy + 0.25 * conduit.y2;
  return {
    x: mx + 6 + (conduit.labelOffsetX || 0),
    y: my - 10 + (conduit.labelOffsetY || 0),
  };
}

export function getConduitLabelBounds(conduit: ConduitItem): LabelBounds | null {
  const text = (conduit.circuit || '').trim();
  const pos = getConduitLabelPos(conduit);
  if (!text || !pos) return null;

  // Approximate monospace glyph width at 9.5px JetBrains Mono (~6.0px/char).
  const width = Math.max(16, text.length * 6.0);
  return {
    x: pos.x - 4,
    y: pos.y - 11,
    width: width + 8,
    height: 15,
  };
}

export function hitTestConduitLabel(conduit: ConduitItem, worldPt: Point2D): boolean {
  const bounds = getConduitLabelBounds(conduit);
  if (!bounds) return false;
  return (
    worldPt.x >= bounds.x &&
    worldPt.x <= bounds.x + bounds.width &&
    worldPt.y >= bounds.y &&
    worldPt.y <= bounds.y + bounds.height
  );
}

export function isSymbolVisible(symbol: SymbolItem, visibility?: LayerVisibility): boolean {
  if (!visibility) return true;
  const cat = SYMBOL_CATALOG[symbol.type]?.category;
  if (cat === 'architecture') return visibility.architecture;
  if (cat === 'lighting' || cat === 'switches') return visibility.lighting;
  return visibility.outlets;
}

export function isLayeredItemVisible(entry: LayeredItem, visibility?: LayerVisibility): boolean {
  if (!visibility) return true;
  switch (entry.kind) {
    case 'image':
      return visibility.images;
    case 'wall':
      return visibility.architecture;
    case 'conduit':
      return visibility.conduits;
    case 'text':
      return visibility.rooms;
    case 'dimension':
      return visibility.dimensions !== false;
    case 'symbol':
      return isSymbolVisible(entry.item, visibility);
  }
}

export function hitTestAnyConduitLabel(doc: ProjectDocument, worldPt: Point2D): ConduitItem | null {
  if (doc.layerVisibility && !doc.layerVisibility.conduits) return null;
  for (let i = doc.conduits.length - 1; i >= 0; i--) {
    const cond = doc.conduits[i];
    if (hitTestConduitLabel(cond, worldPt)) {
      return cond;
    }
  }
  return null;
}

export function isElementLocked(doc: ProjectDocument, ref: SelectionRef): boolean {
  switch (ref.kind) {
    case 'symbol':
      return Boolean(doc.symbols.find((i) => i.id === ref.id)?.locked);
    case 'wall':
      return Boolean(doc.walls.find((i) => i.id === ref.id)?.locked);
    case 'conduit':
      return Boolean(doc.conduits.find((i) => i.id === ref.id)?.locked);
    case 'text':
      return Boolean(doc.texts.find((i) => i.id === ref.id)?.locked);
    case 'image':
      return Boolean(doc.images.find((i) => i.id === ref.id)?.locked);
    case 'dimension':
      return Boolean((doc.dimensions || []).find((i) => i.id === ref.id)?.locked);
  }
}

export function getDimensionLinePoints(dim: DimensionItem): {
  a: Point2D;
  b: Point2D;
  mid: Point2D;
  nx: number;
  ny: number;
  lengthPx: number;
  lengthMeters: number;
  angleRad: number;
} {
  const dx = dim.x2 - dim.x1;
  const dy = dim.y2 - dim.y1;
  const lengthPx = Math.hypot(dx, dy);
  const nx = lengthPx > 1e-6 ? -dy / lengthPx : 0;
  const ny = lengthPx > 1e-6 ? dx / lengthPx : -1;
  const off = Number.isFinite(dim.offsetPx) ? dim.offsetPx : 18;
  const a = { x: dim.x1 + nx * off, y: dim.y1 + ny * off };
  const b = { x: dim.x2 + nx * off, y: dim.y2 + ny * off };
  return {
    a,
    b,
    mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    nx,
    ny,
    lengthPx,
    lengthMeters: lengthPx / PIXELS_PER_METER,
    angleRad: Math.atan2(dy, dx),
  };
}

export function hitTestSelectedHandle(
  doc: ProjectDocument,
  selectedItems: SelectionRef[],
  worldPt: Point2D
): DragHandle | null {
  const selectedSymbols = new Set(
    selectedItems.filter((i) => i.kind === 'symbol').map((i) => i.id)
  );
  const selectedConduits = new Set(
    selectedItems.filter((i) => i.kind === 'conduit').map((i) => i.id)
  );
  const selectedWalls = new Set(selectedItems.filter((i) => i.kind === 'wall').map((i) => i.id));
  const selectedDims = new Set(selectedItems.filter((i) => i.kind === 'dimension').map((i) => i.id));

  for (let i = doc.symbols.length - 1; i >= 0; i--) {
    const sym = doc.symbols[i];
    if (!selectedSymbols.has(sym.id) || sym.locked) continue;
    const rh = getRotateHandlePos(sym, doc.globalSymbolScale);
    if (Math.hypot(worldPt.x - rh.x, worldPt.y - rh.y) <= 9) {
      return { type: 'rotate', symbolId: sym.id };
    }
    if (hitTestSymbolLabel(sym, worldPt, doc.globalSymbolScale)) {
      return { type: 'label', symbolId: sym.id };
    }
  }

  for (let i = doc.conduits.length - 1; i >= 0; i--) {
    const cond = doc.conduits[i];
    if (!selectedConduits.has(cond.id) || cond.locked) continue;
    if (Math.hypot(worldPt.x - cond.cx, worldPt.y - cond.cy) <= 9) {
      return { type: 'conduit-control', conduitId: cond.id };
    }
    if (Math.hypot(worldPt.x - cond.x1, worldPt.y - cond.y1) <= 9) {
      return { type: 'conduit-p1', conduitId: cond.id };
    }
    if (Math.hypot(worldPt.x - cond.x2, worldPt.y - cond.y2) <= 9) {
      return { type: 'conduit-p2', conduitId: cond.id };
    }
    if (hitTestConduitLabel(cond, worldPt)) {
      return { type: 'conduit-label', conduitId: cond.id };
    }
  }

  for (let i = doc.walls.length - 1; i >= 0; i--) {
    const wall = doc.walls[i];
    if (!selectedWalls.has(wall.id) || wall.locked) continue;
    if (Math.hypot(worldPt.x - wall.x1, worldPt.y - wall.y1) <= 9) {
      return { type: 'wall-p1', wallId: wall.id };
    }
    if (Math.hypot(worldPt.x - wall.x2, worldPt.y - wall.y2) <= 9) {
      return { type: 'wall-p2', wallId: wall.id };
    }
  }

  const dims = doc.dimensions || [];
  for (let i = dims.length - 1; i >= 0; i--) {
    const dim = dims[i];
    if (!selectedDims.has(dim.id) || dim.locked) continue;
    const geom = getDimensionLinePoints(dim);
    if (
      Math.hypot(worldPt.x - dim.x1, worldPt.y - dim.y1) <= 9 ||
      Math.hypot(worldPt.x - geom.a.x, worldPt.y - geom.a.y) <= 9
    ) {
      return { type: 'dim-p1', dimId: dim.id };
    }
    if (
      Math.hypot(worldPt.x - dim.x2, worldPt.y - dim.y2) <= 9 ||
      Math.hypot(worldPt.x - geom.b.x, worldPt.y - geom.b.y) <= 9
    ) {
      return { type: 'dim-p2', dimId: dim.id };
    }
  }

  return null;
}

export function hitTestAnySymbolLabel(doc: ProjectDocument, worldPt: Point2D): SymbolItem | null {
  for (let i = doc.symbols.length - 1; i >= 0; i--) {
    const sym = doc.symbols[i];
    if (!isSymbolVisible(sym, doc.layerVisibility)) continue;
    if (hitTestSymbolLabel(sym, worldPt, doc.globalSymbolScale)) {
      return sym;
    }
  }
  return null;
}

export function expandSelectionWithGroups(
  doc: ProjectDocument,
  ref: SelectionRef
): SelectionRef[] {
  const group = doc.groups.find((g) =>
    g.members.some((m) => m.id === ref.id && m.kind === ref.kind)
  );
  return group ? group.members.map((m) => ({ ...m })) : [ref];
}

export function getRotateHandlePos(symbol: SymbolItem, globalScale: number): Point2D {
  const sc = getSymbolScale(symbol, globalScale);
  const rotDist = 28 * sc + 10;
  const rad = ((symbol.rotation || 0) * Math.PI) / 180;
  return {
    x: symbol.x + Math.sin(rad) * rotDist,
    y: symbol.y - Math.cos(rad) * rotDist,
  };
}

export function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
}

export function snapPointToGrid(pt: Point2D, gridStepMeters: number, enabled: boolean): Point2D {
  if (!enabled) return pt;
  const stepPx = (gridStepMeters || 0.25) * PIXELS_PER_METER;
  return {
    x: Math.round(pt.x / stepPx) * stepPx,
    y: Math.round(pt.y / stepPx) * stepPx,
  };
}

export function snapToNearestWall(walls: WallItem[], x: number, y: number, maxDist = 18): WallSnapResult | null {
  let best: WallSnapResult | null = null;
  let bestDist = maxDist;

  for (const w of walls) {
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) continue;

    let t = ((x - w.x1) * dx + (y - w.y1) * dy) / lenSq;
    t = Math.max(0.05, Math.min(0.95, t));
    const px = w.x1 + t * dx;
    const py = w.y1 + t * dy;
    const d = Math.hypot(x - px, y - py);

    if (d < bestDist) {
      bestDist = d;
      const len = Math.sqrt(lenSq);
      best = {
        x: px,
        y: py,
        rotation: Math.round((Math.atan2(dy, dx) * 180) / Math.PI),
        nx: -dy / len,
        ny: dx / len,
        thickness: w.thickness || 8,
      };
    }
  }

  return best;
}

export function getWallOffsetForSymbol(
  type: string,
  wallSnap: WallSnapResult,
  x: number,
  y: number
): { x: number; y: number; rotation: number } {
  const side = (x - wallSnap.x) * wallSnap.nx + (y - wallSnap.y) * wallSnap.ny >= 0 ? 1 : -1;
  const baseAngle = (Math.atan2(wallSnap.ny * side, wallSnap.nx * side) * 180) / Math.PI;

  if (type === 'switch_outlet') {
    const d = wallSnap.thickness / 2 + 8.5;
    return {
      x: wallSnap.x + wallSnap.nx * d * side,
      y: wallSnap.y + wallSnap.ny * d * side,
      rotation: Math.round((baseAngle + 90 + 360) % 360),
    };
  }

  if (WALL_MOUNTED_SYMBOLS.has(type)) {
    const d = wallSnap.thickness / 2 + 0.5;
    return {
      x: wallSnap.x + wallSnap.nx * d * side,
      y: wallSnap.y + wallSnap.ny * d * side,
      rotation: Math.round((baseAngle + (type === 'light_wall' ? 0 : 90) + 360) % 360),
    };
  }

  if (FLUSH_WALL_SYMBOLS.has(type)) {
    const d = wallSnap.thickness / 2;
    return {
      x: wallSnap.x + wallSnap.nx * d * side,
      y: wallSnap.y + wallSnap.ny * d * side,
      rotation: Math.round((baseAngle + 90 + 360) % 360),
    };
  }

  return { x: wallSnap.x, y: wallSnap.y, rotation: wallSnap.rotation };
}

export function getAllLayeredItems(doc: ProjectDocument): LayeredItem[] {
  const list: LayeredItem[] = [];
  doc.images.forEach((item, idx) => list.push({ kind: 'image', item, order: item.zIndex ?? 10 + idx }));
  doc.walls.forEach((item, idx) => list.push({ kind: 'wall', item, order: item.zIndex ?? 100 + idx }));
  doc.conduits.forEach((item, idx) => list.push({ kind: 'conduit', item, order: item.zIndex ?? 200 + idx }));
  doc.symbols.forEach((item, idx) => list.push({ kind: 'symbol', item, order: item.zIndex ?? 300 + idx }));
  doc.texts.forEach((item, idx) => list.push({ kind: 'text', item, order: item.zIndex ?? 400 + idx }));
  (doc.dimensions || []).forEach((item, idx) =>
    list.push({ kind: 'dimension', item, order: item.zIndex ?? 450 + idx })
  );
  return list.sort((a, b) => a.order - b.order);
}

export function getWallDoorCuts(
  wall: WallItem,
  symbols: SymbolItem[],
  _globalScale: number,
  allWalls?: WallItem[]
): Array<[number, number]> {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return [];

  const ux = dx / len;
  const uy = dy / len;
  const wallAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const cuts: Array<[number, number]> = [];

  for (const s of symbols) {
    if (s.type !== 'door' && s.type !== 'window') continue;
    const proj = (s.x - wall.x1) * ux + (s.y - wall.y1) * uy;
    const perp = Math.abs(-(s.x - wall.x1) * uy + (s.y - wall.y1) * ux);
    if (perp > 12 || proj < 0 || proj > len) continue;

    if (s.type === 'door') {
      const relRad = (((s.rotation || 0) - wallAngle) * Math.PI) / 180;
      if (allWalls && allWalls.length > 1) {
        const myAlign = Math.abs(Math.cos(relRad));
        const belongsToOtherWall = allWalls.some((other) => {
          if (other.id === wall.id) return false;
          const odx = other.x2 - other.x1;
          const ody = other.y2 - other.y1;
          const olen = Math.hypot(odx, ody);
          if (olen < 1) return false;
          const oux = odx / olen;
          const ouy = ody / olen;
          const oproj = (s.x - other.x1) * oux + (s.y - other.y1) * ouy;
          if (oproj < 0 || oproj > olen) return false;
          const operp = Math.abs(-(s.x - other.x1) * ouy + (s.y - other.y1) * oux);
          if (operp > 12) return false;
          if (operp < perp - 0.5) return true;
          if (Math.abs(operp - perp) <= 0.5) {
            const otherAngle = (Math.atan2(ody, odx) * 180) / Math.PI;
            const otherAlign = Math.abs(Math.cos((((s.rotation || 0) - otherAngle) * Math.PI) / 180));
            return otherAlign > myAlign + 0.01;
          }
          return false;
        });
        if (belongsToOtherWall) continue;
      }

      const leafPx = Math.max(0.3, s.widthMeters || 0.8) * PIXELS_PER_METER;
      const threshProj = (s.flipX ? -1 : 1) * Math.cos(relRad);
      const leafProj = (s.flipY ? -1 : 1) * Math.sin(relRad);
      const dominant = Math.abs(threshProj) >= Math.abs(leafProj) ? threshProj : leafProj;
      const dir = dominant >= 0 ? 1 : -1;
      const a = Math.max(0, Math.min(len, proj));
      const b = Math.max(0, Math.min(len, proj + dir * leafPx));
      cuts.push([Math.min(a, b), Math.max(a, b)]);
    } else {
      const diff = Math.abs((((s.rotation || 0) - wallAngle + 540) % 360) - 180);
      if (diff > 20 && Math.abs(diff - 180) > 20) continue;
      const halfW = ((s.widthMeters || 1.2) * PIXELS_PER_METER) / 2;
      cuts.push([Math.max(0, proj - halfW), Math.min(len, proj + halfW)]);
    }
  }

  return cuts.sort((a, b) => a[0] - b[0]);
}

export function hitTestSymbol(item: SymbolItem, worldPt: Point2D): boolean {
  if (item.type === 'door' || item.type === 'window') {
    const rad = -((item.rotation || 0) * Math.PI) / 180;
    const dx = worldPt.x - item.x;
    const dy = worldPt.y - item.y;
    const rx = dx * Math.cos(rad) - dy * Math.sin(rad);
    const ry = dx * Math.sin(rad) + dy * Math.cos(rad);
    const lx = item.flipX ? -rx : rx;
    const ly = item.flipY ? -ry : ry;

    if (item.type === 'door') {
      const r = Math.max(0.3, item.widthMeters || 0.8) * PIXELS_PER_METER;
      if (Math.hypot(lx, ly) <= 14) return true;
      if (distToSegment(lx, ly, 0, 0, 0, -r) <= 10) return true;
      if (distToSegment(lx, ly, 0, 0, r, 0) <= 10) return true;
      return lx >= -6 && ly <= 6 && Math.hypot(lx, ly) <= r + 8;
    }

    const halfW = (Math.max(0.4, item.widthMeters || 1.2) * PIXELS_PER_METER) / 2;
    return Math.abs(lx) <= halfW + 6 && Math.abs(ly) <= 12;
  }

  return Math.hypot(worldPt.x - item.x, worldPt.y - item.y) < 18;
}

export function hitTestElements(doc: ProjectDocument, worldPt: Point2D): SelectionRef | null {
  const ordered = getAllLayeredItems(doc);
  for (let i = ordered.length - 1; i >= 0; i--) {
    const entry = ordered[i];
    if (!isLayeredItemVisible(entry, doc.layerVisibility)) continue;
    const { kind, item } = entry;
    if (kind === 'symbol' && hitTestSymbol(item, worldPt)) {
      return { id: item.id, kind };
    }
    if (kind === 'wall' && distToSegment(worldPt.x, worldPt.y, item.x1, item.y1, item.x2, item.y2) < 10) {
      return { id: item.id, kind };
    }
    if (
      kind === 'conduit' &&
      (distToSegment(worldPt.x, worldPt.y, item.x1, item.y1, item.x2, item.y2) < 10 ||
        distToSegment(worldPt.x, worldPt.y, item.x1, item.y1, item.cx, item.cy) < 10)
    ) {
      return { id: item.id, kind };
    }
    if (kind === 'text' && Math.abs(worldPt.x - item.x) < 55 && Math.abs(worldPt.y - item.y) < 18) {
      return { id: item.id, kind };
    }
    if (kind === 'dimension') {
      const geom = getDimensionLinePoints(item);
      if (
        distToSegment(worldPt.x, worldPt.y, geom.a.x, geom.a.y, geom.b.x, geom.b.y) < 10 ||
        distToSegment(worldPt.x, worldPt.y, item.x1, item.y1, geom.a.x, geom.a.y) < 8 ||
        distToSegment(worldPt.x, worldPt.y, item.x2, item.y2, geom.b.x, geom.b.y) < 8
      ) {
        return { id: item.id, kind };
      }
    }
    if (
      kind === 'image' &&
      !item.locked &&
      worldPt.x >= item.x &&
      worldPt.x <= item.x + item.width &&
      worldPt.y >= item.y &&
      worldPt.y <= item.y + item.height
    ) {
      return { id: item.id, kind };
    }
  }
  return null;
}

export function constrainToOrthoAngle(
  origin: Point2D,
  target: Point2D,
  stepDeg = 45
): Point2D {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) return target;
  const stepRad = (stepDeg * Math.PI) / 180;
  const snappedAngle = Math.round(Math.atan2(dy, dx) / stepRad) * stepRad;
  return {
    x: origin.x + Math.cos(snappedAngle) * dist,
    y: origin.y + Math.sin(snappedAngle) * dist,
  };
}

export function resizeWallLengthMeters(wall: WallItem, nextMeters: number): Pick<WallItem, 'x2' | 'y2'> {
  const safeMeters = Math.max(0.1, nextMeters);
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const len = Math.hypot(dx, dy);
  const ux = len > 1e-6 ? dx / len : 1;
  const uy = len > 1e-6 ? dy / len : 0;
  const nextLenPx = safeMeters * PIXELS_PER_METER;
  return {
    x2: wall.x1 + ux * nextLenPx,
    y2: wall.y1 + uy * nextLenPx,
  };
}

export function computeWallEndByLengthMeters(
  start: Point2D,
  cursor: Point2D,
  meters: number
): Point2D {
  const safeMeters = Math.max(0.05, Math.min(200, meters));
  const dx = cursor.x - start.x;
  const dy = cursor.y - start.y;
  const len = Math.hypot(dx, dy);
  const ux = len > 1e-6 ? dx / len : 1;
  const uy = len > 1e-6 ? dy / len : 0;
  const lenPx = safeMeters * PIXELS_PER_METER;
  return {
    x: Math.round((start.x + ux * lenPx) * 100) / 100,
    y: Math.round((start.y + uy * lenPx) * 100) / 100,
  };
}

export function snapToWallEndpointOrEdge(
  walls: WallItem[],
  pt: Point2D,
  endpointTolerance = 14,
  edgeTolerance = 10
): Point2D | null {
  let bestEndpoint: Point2D | null = null;
  let bestEndDist = endpointTolerance;

  for (const w of walls) {
    const d1 = Math.hypot(pt.x - w.x1, pt.y - w.y1);
    if (d1 <= bestEndDist) {
      bestEndDist = d1;
      bestEndpoint = { x: w.x1, y: w.y1 };
    }
    const d2 = Math.hypot(pt.x - w.x2, pt.y - w.y2);
    if (d2 <= bestEndDist) {
      bestEndDist = d2;
      bestEndpoint = { x: w.x2, y: w.y2 };
    }
  }
  if (bestEndpoint) return bestEndpoint;

  let bestEdge: Point2D | null = null;
  let bestEdgeDist = edgeTolerance;
  for (const w of walls) {
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1) continue;
    let t = ((pt.x - w.x1) * dx + (pt.y - w.y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const px = w.x1 + t * dx;
    const py = w.y1 + t * dy;
    const d = Math.hypot(pt.x - px, pt.y - py);
    if (d <= bestEdgeDist) {
      bestEdgeDist = d;
      bestEdge = { x: px, y: py };
    }
  }
  return bestEdge;
}

export interface WallJunctionPoint {
  x: number;
  y: number;
  thickness: number;
  color: string;
}

export function findWallJunctionPoints(
  walls: WallItem[],
  tolerance = 4
): WallJunctionPoint[] {
  const junctions: WallJunctionPoint[] = [];
  const seen = new Set<string>();

  const register = (x: number, y: number, thickness: number, color: string) => {
    const key = `${Math.round(x / 2)}:${Math.round(y / 2)}`;
    if (seen.has(key)) return;
    seen.add(key);
    junctions.push({ x, y, thickness, color });
  };

  for (let i = 0; i < walls.length; i++) {
    const a = walls[i];
    const endpoints: Point2D[] = [
      { x: a.x1, y: a.y1 },
      { x: a.x2, y: a.y2 },
    ];
    for (const ep of endpoints) {
      for (let j = 0; j < walls.length; j++) {
        if (i === j) continue;
        const b = walls[j];
        if (distToSegment(ep.x, ep.y, b.x1, b.y1, b.x2, b.y2) <= tolerance) {
          register(ep.x, ep.y, Math.max(a.thickness || 8, b.thickness || 8), a.color || b.color || '');
          break;
        }
      }
    }
  }

  return junctions;
}

export function getQuadraticBezierLength(
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number,
  segments = 24
): number {
  let total = 0;
  let prevX = x1;
  let prevY = y1;
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const inv = 1 - t;
    const x = inv * inv * x1 + 2 * inv * t * cx + t * t * x2;
    const y = inv * inv * y1 + 2 * inv * t * cy + t * t * y2;
    total += Math.hypot(x - prevX, y - prevY);
    prevX = x;
    prevY = y;
  }
  return total;
}

export function findNearestElectricalSymbol(
  symbols: SymbolItem[],
  worldPt: Point2D,
  maxDist = 22
): SymbolItem | null {
  let best: SymbolItem | null = null;
  let bestDist = maxDist;

  for (const s of symbols) {
    if (SYMBOL_CATALOG[s.type]?.isArch) continue;
    const d = Math.hypot(worldPt.x - s.x, worldPt.y - s.y);
    if (d <= bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

export function syncConduitsForMovedSymbols(
  conduits: ConduitItem[],
  origSymbols: SymbolItem[],
  nextSymbols: SymbolItem[],
  movedSymbolIds: Set<string>,
  skipConduitIds: Set<string> = new Set()
): ConduitItem[] {
  if (movedSymbolIds.size === 0) return conduits;

  const origById = new Map(origSymbols.map((s) => [s.id, s]));
  const nextById = new Map(nextSymbols.map((s) => [s.id, s]));

  const findEndpointSymbol = (
    linkedId: string | undefined,
    px: number,
    py: number
  ): { orig: SymbolItem; next: SymbolItem } | null => {
    if (linkedId) {
      if (!movedSymbolIds.has(linkedId)) return null;
      const orig = origById.get(linkedId);
      const next = nextById.get(linkedId);
      return orig && next ? { orig, next } : null;
    }
    for (const symId of movedSymbolIds) {
      const orig = origById.get(symId);
      const next = nextById.get(symId);
      if (orig && next && Math.hypot(px - orig.x, py - orig.y) <= 4) {
        return { orig, next };
      }
    }
    return null;
  };

  return conduits.map((c) => {
    if (skipConduitIds.has(c.id) || c.locked) return c;
    const startMatch = findEndpointSymbol(c.startSymbolId, c.x1, c.y1);
    const endMatch = findEndpointSymbol(c.endSymbolId, c.x2, c.y2);
    if (!startMatch && !endMatch) return c;

    const sdx = startMatch ? startMatch.next.x - startMatch.orig.x : 0;
    const sdy = startMatch ? startMatch.next.y - startMatch.orig.y : 0;
    const edx = endMatch ? endMatch.next.x - endMatch.orig.x : 0;
    const edy = endMatch ? endMatch.next.y - endMatch.orig.y : 0;

    return {
      ...c,
      x1: startMatch ? startMatch.next.x : c.x1,
      y1: startMatch ? startMatch.next.y : c.y1,
      startSymbolId: startMatch ? startMatch.next.id : c.startSymbolId,
      x2: endMatch ? endMatch.next.x : c.x2,
      y2: endMatch ? endMatch.next.y : c.y2,
      endSymbolId: endMatch ? endMatch.next.id : c.endSymbolId,
      cx: c.cx + (sdx + edx) / 2,
      cy: c.cy + (sdy + edy) / 2,
    };
  });
}

export function calibrateReferenceImageScale(
  image: ReferenceImageItem,
  p1: Point2D,
  p2: Point2D,
  realMeters: number
): Pick<ReferenceImageItem, 'x' | 'y' | 'width' | 'height'> | null {
  const measuredPx = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (!Number.isFinite(measuredPx) || measuredPx < 1) return null;
  if (!Number.isFinite(realMeters) || realMeters <= 0) return null;

  const targetPx = Math.max(0.05, realMeters) * PIXELS_PER_METER;
  const factor = Math.max(0.05, Math.min(20, targetPx / measuredPx));

  return {
    x: p1.x + (image.x - p1.x) * factor,
    y: p1.y + (image.y - p1.y) * factor,
    width: image.width * factor,
    height: image.height * factor,
  };
}

export function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): boolean {
  // Liang-Barsky line clipping against [minX, maxX] x [minY, maxY]
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const checks: Array<[number, number]> = [
    [-dx, x1 - minX],
    [dx, maxX - x1],
    [-dy, y1 - minY],
    [dy, maxY - y1],
  ];

  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

function getSymbolMarqueeBounds(
  item: SymbolItem,
  globalScale: number
): { minX: number; minY: number; maxX: number; maxY: number } {
  if (item.type === 'door' || item.type === 'window') {
    const rad = ((item.rotation || 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const fx = item.flipX ? -1 : 1;
    const fy = item.flipY ? -1 : 1;
    const toWorld = (lx: number, ly: number): Point2D => {
      const sx = lx * fx;
      const sy = ly * fy;
      return {
        x: item.x + sx * cos - sy * sin,
        y: item.y + sx * sin + sy * cos,
      };
    };

    const pts: Point2D[] =
      item.type === 'door'
        ? (() => {
            const r = Math.max(0.3, item.widthMeters || 0.8) * PIXELS_PER_METER;
            return [
              toWorld(0, 0),
              toWorld(0, -r),
              toWorld(r, 0),
              toWorld(r * Math.SQRT1_2, -r * Math.SQRT1_2),
            ];
          })()
        : (() => {
            const hw = (Math.max(0.4, item.widthMeters || 1.2) * PIXELS_PER_METER) / 2;
            return [
              toWorld(-hw, -4),
              toWorld(hw, -4),
              toWorld(hw, 4),
              toWorld(-hw, 4),
            ];
          })();

    return {
      minX: Math.min(...pts.map((p) => p.x)),
      minY: Math.min(...pts.map((p) => p.y)),
      maxX: Math.max(...pts.map((p) => p.x)),
      maxY: Math.max(...pts.map((p) => p.y)),
    };
  }

  const r = Math.max(8, 12 * getSymbolScale(item, globalScale));
  return {
    minX: item.x - r,
    minY: item.y - r,
    maxX: item.x + r,
    maxY: item.y + r,
  };
}

function rectsIntersect(
  aMinX: number,
  aMinY: number,
  aMaxX: number,
  aMaxY: number,
  bMinX: number,
  bMinY: number,
  bMaxX: number,
  bMaxY: number
): boolean {
  return aMinX <= bMaxX && aMaxX >= bMinX && aMinY <= bMaxY && aMaxY >= bMinY;
}

export function selectElementsInRect(
  doc: ProjectDocument,
  p1: Point2D,
  p2: Point2D
): SelectionRef[] {
  const minX = Math.min(p1.x, p2.x);
  const maxX = Math.max(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const maxY = Math.max(p1.y, p2.y);

  const seen = new Set<string>();
  const out: SelectionRef[] = [];
  const addRef = (ref: SelectionRef) => {
    for (const member of expandSelectionWithGroups(doc, ref)) {
      if (isElementLocked(doc, member)) continue;
      const key = `${member.kind}:${member.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(member);
      }
    }
  };

  for (const entry of getAllLayeredItems(doc)) {
    if (!isLayeredItemVisible(entry, doc.layerVisibility)) continue;
    if (entry.item.locked) continue;

    switch (entry.kind) {
      case 'symbol': {
        const b = getSymbolMarqueeBounds(entry.item, doc.globalSymbolScale);
        if (rectsIntersect(b.minX, b.minY, b.maxX, b.maxY, minX, minY, maxX, maxY)) {
          addRef({ id: entry.item.id, kind: 'symbol' });
        }
        break;
      }

      case 'wall': {
        const w = entry.item;
        if (segmentIntersectsRect(w.x1, w.y1, w.x2, w.y2, minX, minY, maxX, maxY)) {
          addRef({ id: w.id, kind: 'wall' });
        }
        break;
      }

      case 'conduit': {
        const c = entry.item;
        const segments = 12;
        let prevX = c.x1;
        let prevY = c.y1;
        let hit = false;
        for (let i = 1; i <= segments; i++) {
          const t = i / segments;
          const inv = 1 - t;
          const nx = inv * inv * c.x1 + 2 * inv * t * c.cx + t * t * c.x2;
          const ny = inv * inv * c.y1 + 2 * inv * t * c.cy + t * t * c.y2;
          if (segmentIntersectsRect(prevX, prevY, nx, ny, minX, minY, maxX, maxY)) {
            hit = true;
            break;
          }
          prevX = nx;
          prevY = ny;
        }
        if (hit) addRef({ id: c.id, kind: 'conduit' });
        break;
      }

      case 'text': {
        const t = entry.item;
        if (rectsIntersect(t.x - 36, t.y - 10, t.x + 36, t.y + 10, minX, minY, maxX, maxY)) {
          addRef({ id: t.id, kind: 'text' });
        }
        break;
      }

      case 'dimension': {
        const d = entry.item;
        const geom = getDimensionLinePoints(d);
        if (
          segmentIntersectsRect(geom.a.x, geom.a.y, geom.b.x, geom.b.y, minX, minY, maxX, maxY) ||
          segmentIntersectsRect(d.x1, d.y1, geom.a.x, geom.a.y, minX, minY, maxX, maxY) ||
          segmentIntersectsRect(d.x2, d.y2, geom.b.x, geom.b.y, minX, minY, maxX, maxY)
        ) {
          addRef({ id: d.id, kind: 'dimension' });
        }
        break;
      }

      case 'image': {
        const img = entry.item;
        if (
          !img.locked &&
          img.x >= minX &&
          img.x + img.width <= maxX &&
          img.y >= minY &&
          img.y + img.height <= maxY
        ) {
          addRef({ id: img.id, kind: 'image' });
        }
        break;
      }
    }
  }

  return out;
}

export function formatMeters(meters: number, decimals = 2): string {
  return meters.toFixed(decimals);
}

export function computePolygonAreaM2(polygon: Point2D[]): number {
  if (!Array.isArray(polygon) || polygon.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    sum += a.x * b.y - b.x * a.y;
  }
  const areaPx2 = Math.abs(sum) / 2;
  return areaPx2 / (PIXELS_PER_METER * PIXELS_PER_METER);
}

export function computePolygonPerimeterM(polygon: Point2D[]): number {
  if (!Array.isArray(polygon) || polygon.length < 2) return 0;
  let perimPx = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    perimPx += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return perimPx / PIXELS_PER_METER;
}

export function isPointInPolygon(
  x: number,
  y: number,
  polygon: Point2D[],
  borderTolerancePx = 14
): boolean {
  if (!Array.isArray(polygon) || polygon.length < 3) return false;

  // Check boundary proximity first so wall-mounted outlets right on room walls match cleanly
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    if (distToSegment(x, y, a.x, a.y, b.x, b.y) <= borderTolerancePx) {
      return true;
    }
  }

  // Standard ray-casting algorithm
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersects =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function createRectPolygon(
  cx: number,
  cy: number,
  widthMeters: number,
  heightMeters: number
): Point2D[] {
  const hw = (Math.max(0.5, widthMeters) * PIXELS_PER_METER) / 2;
  const hh = (Math.max(0.5, heightMeters) * PIXELS_PER_METER) / 2;
  return [
    { x: cx - hw, y: cy - hh },
    { x: cx + hw, y: cy - hh },
    { x: cx + hw, y: cy + hh },
    { x: cx - hw, y: cy + hh },
  ];
}

export function computePinchTransform(
  prevView: { scale: number; offsetX: number; offsetY: number },
  prevA: Point2D,
  prevB: Point2D,
  nextA: Point2D,
  nextB: Point2D,
  minScale = 0.15,
  maxScale = 4.0
): { scale: number; offsetX: number; offsetY: number } {
  const prevMidX = (prevA.x + prevB.x) / 2;
  const prevMidY = (prevA.y + prevB.y) / 2;
  const nextMidX = (nextA.x + nextB.x) / 2;
  const nextMidY = (nextA.y + nextB.y) / 2;

  const prevDist = Math.hypot(prevB.x - prevA.x, prevB.y - prevA.y);
  const nextDist = Math.hypot(nextB.x - nextA.x, nextB.y - nextA.y);
  const scaleRatio = prevDist > 4 ? nextDist / prevDist : 1;

  const nextScale = Math.max(minScale, Math.min(maxScale, prevView.scale * scaleRatio));
  const worldMidX = (prevMidX - prevView.offsetX) / prevView.scale;
  const worldMidY = (prevMidY - prevView.offsetY) / prevView.scale;

  return {
    scale: nextScale,
    offsetX: nextMidX - worldMidX * nextScale,
    offsetY: nextMidY - worldMidY * nextScale,
  };
}
