import type { ProjectDocument, ProjectFloor } from '../types/project';
import { uid } from './id';

export const DEFAULT_FLOOR_ID = 'floor_ground';
export const DEFAULT_FLOOR_NAME = 'Térreo';

export function extractFloorContent(doc: ProjectDocument): Omit<ProjectFloor, 'id' | 'name'> {
  return {
    images: doc.images,
    walls: doc.walls,
    symbols: doc.symbols,
    conduits: doc.conduits,
    texts: doc.texts,
    dimensions: doc.dimensions || [],
    groups: doc.groups,
  };
}

export function getProjectFloors(doc: ProjectDocument): ProjectFloor[] {
  if (!Array.isArray(doc.floors) || doc.floors.length === 0) {
    return [
      {
        id: doc.activeFloorId || DEFAULT_FLOOR_ID,
        name: DEFAULT_FLOOR_NAME,
        ...extractFloorContent(doc),
      },
    ];
  }
  const activeId =
    doc.activeFloorId && doc.floors.some((f) => f.id === doc.activeFloorId)
      ? doc.activeFloorId
      : doc.floors[0].id;

  return doc.floors.map((f) =>
    f.id === activeId
      ? {
          ...f,
          ...extractFloorContent(doc),
        }
      : f
  );
}

export function getActiveFloorId(doc: ProjectDocument): string {
  const floors = getProjectFloors(doc);
  if (doc.activeFloorId && floors.some((f) => f.id === doc.activeFloorId)) {
    return doc.activeFloorId;
  }
  return floors[0].id;
}

export function syncActiveFloor(doc: ProjectDocument): ProjectDocument {
  const floors = getProjectFloors(doc);
  const activeFloorId = getActiveFloorId(doc);
  return {
    ...doc,
    activeFloorId,
    floors,
  };
}

export function switchProjectFloor(doc: ProjectDocument, targetFloorId: string): ProjectDocument {
  const synced = syncActiveFloor(doc);
  const floors = synced.floors || [];
  if (synced.activeFloorId === targetFloorId) return synced;
  const target = floors.find((f) => f.id === targetFloorId);
  if (!target) return synced;

  return {
    ...synced,
    activeFloorId: target.id,
    floors,
    images: target.images,
    walls: target.walls,
    symbols: target.symbols,
    conduits: target.conduits,
    texts: target.texts,
    dimensions: target.dimensions || [],
    groups: target.groups,
  };
}

export function getNextDefaultFloorName(existingFloors: ProjectFloor[]): string {
  const existingNames = new Set(existingFloors.map((f) => f.name.trim().toLowerCase()));
  for (let n = 1; n <= 20; n++) {
    const candidate = `${n}º Pavimento`;
    if (!existingNames.has(candidate.toLowerCase())) return candidate;
  }
  return `Pavimento ${existingFloors.length + 1}`;
}

export function addProjectFloor(
  doc: ProjectDocument,
  name?: string,
  options?: { copyWalls?: boolean }
): ProjectDocument {
  const synced = syncActiveFloor(doc);
  const floors = synced.floors || [];
  const floorName = (name || '').trim() || getNextDefaultFloorName(floors);
  const copiedWalls = options?.copyWalls
    ? synced.walls.map((w) => ({ ...w, id: uid('wall') }))
    : [];

  const newFloor: ProjectFloor = {
    id: uid('floor'),
    name: floorName,
    images: [],
    walls: copiedWalls,
    symbols: [],
    conduits: [],
    texts: [],
    dimensions: [],
    groups: [],
  };

  return {
    ...synced,
    activeFloorId: newFloor.id,
    floors: [...floors, newFloor],
    images: newFloor.images,
    walls: newFloor.walls,
    symbols: newFloor.symbols,
    conduits: newFloor.conduits,
    texts: newFloor.texts,
    dimensions: newFloor.dimensions || [],
    groups: newFloor.groups,
  };
}

export function renameProjectFloor(
  doc: ProjectDocument,
  floorId: string,
  name: string
): ProjectDocument {
  const synced = syncActiveFloor(doc);
  const cleanName = name.trim();
  if (!cleanName) return synced;
  return {
    ...synced,
    floors: (synced.floors || []).map((f) => (f.id === floorId ? { ...f, name: cleanName } : f)),
  };
}

export function deleteProjectFloor(doc: ProjectDocument, floorId: string): ProjectDocument {
  const synced = syncActiveFloor(doc);
  const floors = synced.floors || [];
  if (floors.length <= 1) return synced;
  const idx = floors.findIndex((f) => f.id === floorId);
  if (idx === -1) return synced;

  const remaining = floors.filter((f) => f.id !== floorId);
  if (synced.activeFloorId !== floorId) {
    return {
      ...synced,
      floors: remaining,
    };
  }

  const nextActive = remaining[Math.max(0, idx - 1)] || remaining[0];
  return {
    ...synced,
    activeFloorId: nextActive.id,
    floors: remaining,
    images: nextActive.images,
    walls: nextActive.walls,
    symbols: nextActive.symbols,
    conduits: nextActive.conduits,
    texts: nextActive.texts,
    dimensions: nextActive.dimensions || [],
    groups: nextActive.groups,
  };
}
