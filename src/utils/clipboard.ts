import type {
  ConduitItem,
  DimensionItem,
  ElementGroup,
  ProjectDocument,
  ReferenceImageItem,
  RoomTextItem,
  SelectionRef,
  SymbolItem,
  WallItem,
} from '../types/project';
import { uid } from './id';

export interface ClipboardPayload {
  symbols: SymbolItem[];
  walls: WallItem[];
  conduits: ConduitItem[];
  texts: RoomTextItem[];
  dimensions?: DimensionItem[];
  images: ReferenceImageItem[];
  groups: ElementGroup[];
}

export function extractSelectionPayload(
  doc: ProjectDocument,
  selectedItems: SelectionRef[]
): ClipboardPayload | null {
  if (selectedItems.length === 0) return null;

  const selKeys = new Set(selectedItems.map((i) => `${i.kind}:${i.id}`));
  const symbols = doc.symbols.filter((s) => selKeys.has(`symbol:${s.id}`)).map((s) => structuredClone(s));
  const walls = doc.walls.filter((w) => selKeys.has(`wall:${w.id}`)).map((w) => structuredClone(w));
  const conduits = doc.conduits.filter((c) => selKeys.has(`conduit:${c.id}`)).map((c) => structuredClone(c));
  const texts = doc.texts.filter((t) => selKeys.has(`text:${t.id}`)).map((t) => structuredClone(t));
  const dimensions = (doc.dimensions || [])
    .filter((dim) => selKeys.has(`dimension:${dim.id}`))
    .map((dim) => structuredClone(dim));
  const images = doc.images.filter((img) => selKeys.has(`image:${img.id}`)).map((img) => structuredClone(img));

  const totalCount =
    symbols.length + walls.length + conduits.length + texts.length + dimensions.length + images.length;
  if (totalCount === 0) return null;

  const groups = doc.groups
    .filter((g) => g.members.length > 1 && g.members.every((m) => selKeys.has(`${m.kind}:${m.id}`)))
    .map((g) => structuredClone(g));

  return { symbols, walls, conduits, texts, dimensions, images, groups };
}

export function pasteClipboardPayload(
  doc: ProjectDocument,
  payload: ClipboardPayload,
  offsetPx = 20
): { nextDoc: ProjectDocument; newSelection: SelectionRef[] } {
  const idMap = new Map<string, string>();
  const newSelection: SelectionRef[] = [];

  const nextSymbols = payload.symbols.map((s) => {
    const newId = uid('sym');
    idMap.set(`symbol:${s.id}`, newId);
    newSelection.push({ id: newId, kind: 'symbol' });
    return { ...structuredClone(s), id: newId, x: s.x + offsetPx, y: s.y + offsetPx };
  });

  const nextWalls = payload.walls.map((w) => {
    const newId = uid('wall');
    idMap.set(`wall:${w.id}`, newId);
    newSelection.push({ id: newId, kind: 'wall' });
    return {
      ...structuredClone(w),
      id: newId,
      x1: w.x1 + offsetPx,
      y1: w.y1 + offsetPx,
      x2: w.x2 + offsetPx,
      y2: w.y2 + offsetPx,
    };
  });

  const nextConduits = payload.conduits.map((c) => {
    const newId = uid('cond');
    idMap.set(`conduit:${c.id}`, newId);
    newSelection.push({ id: newId, kind: 'conduit' });
    return {
      ...structuredClone(c),
      id: newId,
      x1: c.x1 + offsetPx,
      y1: c.y1 + offsetPx,
      x2: c.x2 + offsetPx,
      y2: c.y2 + offsetPx,
      cx: c.cx + offsetPx,
      cy: c.cy + offsetPx,
    };
  });

  const nextTexts = payload.texts.map((t) => {
    const newId = uid('txt');
    idMap.set(`text:${t.id}`, newId);
    newSelection.push({ id: newId, kind: 'text' });
    return { ...structuredClone(t), id: newId, x: t.x + offsetPx, y: t.y + offsetPx };
  });

  const nextDimensions = (payload.dimensions || []).map((dim) => {
    const newId = uid('dim');
    idMap.set(`dimension:${dim.id}`, newId);
    newSelection.push({ id: newId, kind: 'dimension' });
    return {
      ...structuredClone(dim),
      id: newId,
      x1: dim.x1 + offsetPx,
      y1: dim.y1 + offsetPx,
      x2: dim.x2 + offsetPx,
      y2: dim.y2 + offsetPx,
    };
  });

  const nextImages = payload.images.map((img) => {
    const newId = uid('img');
    idMap.set(`image:${img.id}`, newId);
    newSelection.push({ id: newId, kind: 'image' });
    return {
      ...structuredClone(img),
      id: newId,
      x: img.x + offsetPx,
      y: img.y + offsetPx,
      locked: false,
    };
  });

  const nextGroups = payload.groups
    .map((g) => ({
      id: uid('grp'),
      members: g.members
        .map((m) => {
          const mappedId = idMap.get(`${m.kind}:${m.id}`);
          return mappedId ? { id: mappedId, kind: m.kind } : null;
        })
        .filter((m): m is SelectionRef => m !== null),
    }))
    .filter((g) => g.members.length > 1);

  return {
    nextDoc: {
      ...doc,
      symbols: [...doc.symbols, ...nextSymbols],
      walls: [...doc.walls, ...nextWalls],
      conduits: [...doc.conduits, ...nextConduits],
      texts: [...doc.texts, ...nextTexts],
      dimensions: [...(doc.dimensions || []), ...nextDimensions],
      images: [...doc.images, ...nextImages],
      groups: [...doc.groups, ...nextGroups],
    },
    newSelection,
  };
}
