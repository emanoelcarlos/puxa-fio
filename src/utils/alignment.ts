import type { AlignAction, SmartGuideLine } from '../types/editor';
import type { ProjectDocument, SelectionRef } from '../types/project';
import { syncConduitsForMovedSymbols } from './geometry';

interface AnchorEntry {
  ref: SelectionRef;
  key: string;
  x: number;
  y: number;
}

function getItemAnchor(doc: ProjectDocument, ref: SelectionRef): { x: number; y: number } | null {
  switch (ref.kind) {
    case 'symbol': {
      const s = doc.symbols.find((i) => i.id === ref.id);
      return s && !s.locked ? { x: s.x, y: s.y } : null;
    }
    case 'text': {
      const t = doc.texts.find((i) => i.id === ref.id);
      return t && !t.locked ? { x: t.x, y: t.y } : null;
    }
    case 'wall': {
      const w = doc.walls.find((i) => i.id === ref.id);
      return w && !w.locked ? { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2 } : null;
    }
    case 'conduit': {
      const c = doc.conduits.find((i) => i.id === ref.id);
      return c && !c.locked ? { x: (c.x1 + c.x2) / 2, y: (c.y1 + c.y2) / 2 } : null;
    }
    case 'image': {
      const img = doc.images.find((i) => i.id === ref.id);
      return img && !img.locked ? { x: img.x + img.width / 2, y: img.y + img.height / 2 } : null;
    }
    case 'dimension': {
      const d = (doc.dimensions || []).find((i) => i.id === ref.id);
      return d && !d.locked ? { x: (d.x1 + d.x2) / 2, y: (d.y1 + d.y2) / 2 } : null;
    }
  }
}

export function alignOrDistributeSelection(
  doc: ProjectDocument,
  selectedItems: SelectionRef[],
  action: AlignAction
): ProjectDocument {
  const anchors: AnchorEntry[] = [];
  for (const ref of selectedItems) {
    const pt = getItemAnchor(doc, ref);
    if (pt) anchors.push({ ref, key: `${ref.kind}:${ref.id}`, x: pt.x, y: pt.y });
  }

  const isDistribute = action === 'distribute-x' || action === 'distribute-y';
  if (anchors.length < (isDistribute ? 3 : 2)) return doc;

  const deltas = new Map<string, { dx: number; dy: number }>();

  if (action === 'distribute-x') {
    const sorted = [...anchors].sort((a, b) => a.x - b.x);
    const minX = sorted[0].x;
    const maxX = sorted[sorted.length - 1].x;
    const step = (maxX - minX) / (sorted.length - 1);
    sorted.forEach((entry, idx) => {
      deltas.set(entry.key, { dx: minX + idx * step - entry.x, dy: 0 });
    });
  } else if (action === 'distribute-y') {
    const sorted = [...anchors].sort((a, b) => a.y - b.y);
    const minY = sorted[0].y;
    const maxY = sorted[sorted.length - 1].y;
    const step = (maxY - minY) / (sorted.length - 1);
    sorted.forEach((entry, idx) => {
      deltas.set(entry.key, { dx: 0, dy: minY + idx * step - entry.y });
    });
  } else {
    const xs = anchors.map((a) => a.x);
    const ys = anchors.map((a) => a.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    for (const entry of anchors) {
      let dx = 0;
      let dy = 0;
      if (action === 'left') dx = minX - entry.x;
      else if (action === 'right') dx = maxX - entry.x;
      else if (action === 'center-x') dx = (minX + maxX) / 2 - entry.x;
      else if (action === 'top') dy = minY - entry.y;
      else if (action === 'bottom') dy = maxY - entry.y;
      else if (action === 'center-y') dy = (minY + maxY) / 2 - entry.y;
      deltas.set(entry.key, { dx, dy });
    }
  }

  const movedSymbolIds = new Set<string>();
  const movedConduitIds = new Set<string>();

  const nextSymbols = doc.symbols.map((s) => {
    const d = deltas.get(`symbol:${s.id}`);
    if (!d || (d.dx === 0 && d.dy === 0)) return s;
    movedSymbolIds.add(s.id);
    return { ...s, x: s.x + d.dx, y: s.y + d.dy };
  });

  const baseConduits = doc.conduits.map((c) => {
    const d = deltas.get(`conduit:${c.id}`);
    if (!d || (d.dx === 0 && d.dy === 0)) return c;
    movedConduitIds.add(c.id);
    return {
      ...c,
      x1: c.x1 + d.dx,
      y1: c.y1 + d.dy,
      x2: c.x2 + d.dx,
      y2: c.y2 + d.dy,
      cx: c.cx + d.dx,
      cy: c.cy + d.dy,
    };
  });

  const nextConduits = syncConduitsForMovedSymbols(
    baseConduits,
    doc.symbols,
    nextSymbols,
    movedSymbolIds,
    movedConduitIds
  );

  return {
    ...doc,
    symbols: nextSymbols,
    conduits: nextConduits,
    texts: doc.texts.map((t) => {
      const d = deltas.get(`text:${t.id}`);
      return d ? { ...t, x: t.x + d.dx, y: t.y + d.dy } : t;
    }),
    walls: doc.walls.map((w) => {
      const d = deltas.get(`wall:${w.id}`);
      return d
        ? { ...w, x1: w.x1 + d.dx, y1: w.y1 + d.dy, x2: w.x2 + d.dx, y2: w.y2 + d.dy }
        : w;
    }),
    images: doc.images.map((img) => {
      const d = deltas.get(`image:${img.id}`);
      return d && !img.locked ? { ...img, x: img.x + d.dx, y: img.y + d.dy } : img;
    }),
    dimensions: (doc.dimensions || []).map((dim) => {
      const d = deltas.get(`dimension:${dim.id}`);
      return d && !dim.locked
        ? { ...dim, x1: dim.x1 + d.dx, y1: dim.y1 + d.dy, x2: dim.x2 + d.dx, y2: dim.y2 + d.dy }
        : dim;
    }),
  };
}

export function computeSmartGuides(
  origDoc: ProjectDocument,
  selectedItems: SelectionRef[],
  proposedDx: number,
  proposedDy: number,
  threshold = 6
): { dx: number; dy: number; guides: SmartGuideLine[] } {
  const selKeys = new Set(selectedItems.map((i) => `${i.kind}:${i.id}`));
  const movingPoints: Array<{ x: number; y: number }> = [];

  for (const ref of selectedItems) {
    if (ref.kind !== 'symbol' && ref.kind !== 'text') continue;
    const pt = getItemAnchor(origDoc, ref);
    if (pt) movingPoints.push({ x: pt.x + proposedDx, y: pt.y + proposedDy });
  }

  if (movingPoints.length === 0) {
    return { dx: proposedDx, dy: proposedDy, guides: [] };
  }

  const staticPoints: Array<{ x: number; y: number }> = [];
  for (const s of origDoc.symbols) {
    if (!selKeys.has(`symbol:${s.id}`)) staticPoints.push({ x: s.x, y: s.y });
  }
  for (const t of origDoc.texts) {
    if (!selKeys.has(`text:${t.id}`)) staticPoints.push({ x: t.x, y: t.y });
  }

  let bestSnapX: { delta: number; coord: number; from: number; to: number } | null = null;
  let bestSnapY: { delta: number; coord: number; from: number; to: number } | null = null;

  for (const mp of movingPoints) {
    for (const sp of staticPoints) {
      const diffX = sp.x - mp.x;
      if (Math.abs(diffX) <= threshold && (!bestSnapX || Math.abs(diffX) < Math.abs(bestSnapX.delta))) {
        bestSnapX = { delta: diffX, coord: sp.x, from: Math.min(mp.y, sp.y), to: Math.max(mp.y, sp.y) };
      }
      const diffY = sp.y - mp.y;
      if (Math.abs(diffY) <= threshold && (!bestSnapY || Math.abs(diffY) < Math.abs(bestSnapY.delta))) {
        bestSnapY = { delta: diffY, coord: sp.y, from: Math.min(mp.x, sp.x), to: Math.max(mp.x, sp.x) };
      }
    }
  }

  const guides: SmartGuideLine[] = [];
  let dx = proposedDx;
  let dy = proposedDy;

  if (bestSnapX) {
    dx += bestSnapX.delta;
    guides.push({ axis: 'x', coord: bestSnapX.coord, from: bestSnapX.from, to: bestSnapX.to });
  }
  if (bestSnapY) {
    dy += bestSnapY.delta;
    guides.push({ axis: 'y', coord: bestSnapY.coord, from: bestSnapY.from, to: bestSnapY.to });
  }

  return { dx, dy, guides };
}
