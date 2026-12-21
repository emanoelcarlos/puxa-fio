import {
  EMPTY_PROJECT_STATE,
  PROJECTS_DB_NAME,
  PROJECTS_DB_VERSION,
  PROJECTS_META_STORE,
  PROJECTS_STORE,
} from '../constants/editor';
import { createDefaultExampleProject } from '../constants/exampleProject';
import type { ProjectDocument } from '../types/project';
import { uid } from './id';
import { normalizeProjectDocument } from './normalize';

export interface ProjectRecord {
  id: string;
  name: string;
  updatedAt: string;
  doc: ProjectDocument;
}

export interface ProjectLibraryState {
  activeId: string;
  projects: ProjectRecord[];
}

interface MetaEntry {
  key: string;
  value: unknown;
}

const META_ACTIVE_ID_KEY = 'activeId';
const META_PROJECT_ORDER_KEY = 'projectOrder';

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function waitForTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function openProjectDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is not available in this environment'));
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(PROJECTS_DB_NAME, PROJECTS_DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROJECTS_META_STORE)) {
        db.createObjectStore(PROJECTS_META_STORE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
        db.createObjectStore(PROJECTS_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

export function createDefaultProjectLibrary(): ProjectLibraryState {
  const defaultDoc = createDefaultExampleProject();
  const initialRecord: ProjectRecord = {
    id: 'proj_default',
    name: defaultDoc.projectName || EMPTY_PROJECT_STATE.projectName,
    updatedAt: new Date().toISOString(),
    doc: defaultDoc,
  };
  return {
    activeId: initialRecord.id,
    projects: [initialRecord],
  };
}

export function createLibraryFromDoc(doc: Partial<ProjectDocument>): ProjectLibraryState {
  const normalized = normalizeProjectDocument(doc);
  const record: ProjectRecord = {
    id: 'proj_default',
    name: normalized.projectName || EMPTY_PROJECT_STATE.projectName,
    updatedAt: new Date().toISOString(),
    doc: normalized,
  };
  return {
    activeId: record.id,
    projects: [record],
  };
}

export async function loadProjectLibrary(): Promise<ProjectLibraryState> {
  let db: IDBDatabase | null = null;
  try {
    db = await openProjectDb();
    const tx = db.transaction([PROJECTS_META_STORE, PROJECTS_STORE], 'readonly');
    const metaStore = tx.objectStore(PROJECTS_META_STORE);
    const projectStore = tx.objectStore(PROJECTS_STORE);

    const [activeMeta, orderMeta, rawRecords] = await Promise.all([
      requestToPromise<MetaEntry | undefined>(metaStore.get(META_ACTIVE_ID_KEY)),
      requestToPromise<MetaEntry | undefined>(metaStore.get(META_PROJECT_ORDER_KEY)),
      requestToPromise<ProjectRecord[]>(projectStore.getAll()),
    ]);

    if (Array.isArray(rawRecords) && rawRecords.length > 0) {
      const normalizedMap = new Map<string, ProjectRecord>();
      for (const raw of rawRecords) {
        if (!raw || typeof raw.id !== 'string' || !raw.doc) continue;
        const doc = normalizeProjectDocument(raw.doc);
        normalizedMap.set(raw.id, {
          id: raw.id,
          name: (raw.name || doc.projectName || EMPTY_PROJECT_STATE.projectName).trim(),
          updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
          doc,
        });
      }

      if (normalizedMap.size > 0) {
        const order = Array.isArray(orderMeta?.value)
          ? (orderMeta.value as unknown[]).filter((id): id is string => typeof id === 'string')
          : [];

        const orderedProjects: ProjectRecord[] = [];
        for (const id of order) {
          const rec = normalizedMap.get(id);
          if (rec) {
            orderedProjects.push(rec);
            normalizedMap.delete(id);
          }
        }
        for (const remaining of normalizedMap.values()) {
          orderedProjects.push(remaining);
        }

        const storedActiveId = typeof activeMeta?.value === 'string' ? activeMeta.value : '';
        const activeId = orderedProjects.some((p) => p.id === storedActiveId)
          ? storedActiveId
          : orderedProjects[0].id;

        return { activeId, projects: orderedProjects };
      }
    }
  } catch {
    // Fallback to default example project when IndexedDB is unavailable or empty/corrupt.
  } finally {
    db?.close();
  }

  return createDefaultProjectLibrary();
}

export async function saveProjectLibrary(state: ProjectLibraryState): Promise<void> {
  const db = await openProjectDb();
  try {
    const tx = db.transaction([PROJECTS_META_STORE, PROJECTS_STORE], 'readwrite');
    const metaStore = tx.objectStore(PROJECTS_META_STORE);
    const projectStore = tx.objectStore(PROJECTS_STORE);

    const txDone = waitForTransaction(tx);

    metaStore.put({ key: META_ACTIVE_ID_KEY, value: state.activeId });
    metaStore.put({
      key: META_PROJECT_ORDER_KEY,
      value: state.projects.map((p) => p.id),
    });

    const keepIds = new Set(state.projects.map((p) => p.id));
    const keysReq = projectStore.getAllKeys();
    keysReq.onsuccess = () => {
      const existingKeys = keysReq.result;
      for (const key of existingKeys) {
        if (typeof key === 'string' && !keepIds.has(key)) {
          projectStore.delete(key);
        }
      }
      for (const project of state.projects) {
        projectStore.put(project);
      }
    };

    await txDone;
  } finally {
    db.close();
  }
}

export async function clearProjectLibraryStorage(): Promise<void> {
  const db = await openProjectDb();
  try {
    const tx = db.transaction([PROJECTS_META_STORE, PROJECTS_STORE], 'readwrite');
    const txDone = waitForTransaction(tx);
    tx.objectStore(PROJECTS_META_STORE).clear();
    tx.objectStore(PROJECTS_STORE).clear();
    await txDone;
  } finally {
    db.close();
  }
}

export function createProjectRecord(
  name?: string,
  initialDoc?: ProjectDocument
): ProjectRecord {
  const cleanName = (name || '').trim() || 'Novo Projeto';
  const baseDoc = initialDoc
    ? normalizeProjectDocument({ ...structuredClone(initialDoc), projectName: cleanName })
    : normalizeProjectDocument({ ...EMPTY_PROJECT_STATE, projectName: cleanName });

  return {
    id: uid('proj'),
    name: cleanName,
    updatedAt: new Date().toISOString(),
    doc: baseDoc,
  };
}

export function formatProjectTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortProjectDate(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';

  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  const timeStr = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return `Hoje, ${timeStr}`;

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();
  if (isYesterday) return `Ontem, ${timeStr}`;

  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}
