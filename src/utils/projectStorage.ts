import { EMPTY_PROJECT_STATE, PROJECTS_STORAGE_KEY, STORAGE_KEY } from '../constants/editor';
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

function loadLegacyDocument(): ProjectDocument {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<ProjectDocument>;
      return normalizeProjectDocument(parsed);
    }
  } catch {
    // Fallback to default example project when localStorage is unavailable or corrupt.
  }
  return createDefaultExampleProject();
}

export function loadProjectLibrary(): ProjectLibraryState {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ProjectLibraryState>;
      if (Array.isArray(parsed.projects) && parsed.projects.length > 0) {
        const projects: ProjectRecord[] = parsed.projects
          .filter((p): p is ProjectRecord => Boolean(p && typeof p.id === 'string' && p.doc))
          .map((p) => {
            const doc = normalizeProjectDocument(p.doc);
            return {
              id: p.id,
              name: (p.name || doc.projectName || EMPTY_PROJECT_STATE.projectName).trim(),
              updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : new Date().toISOString(),
              doc,
            };
          });

        if (projects.length > 0) {
          const activeId =
            typeof parsed.activeId === 'string' && projects.some((p) => p.id === parsed.activeId)
              ? parsed.activeId
              : projects[0].id;
          return { activeId, projects };
        }
      }
    }
  } catch {
    // Fallback to legacy single-project storage.
  }

  const legacyDoc = loadLegacyDocument();
  const initialRecord: ProjectRecord = {
    id: 'proj_default',
    name: legacyDoc.projectName || EMPTY_PROJECT_STATE.projectName,
    updatedAt: new Date().toISOString(),
    doc: legacyDoc,
  };
  return {
    activeId: initialRecord.id,
    projects: [initialRecord],
  };
}

export function saveProjectLibrary(state: ProjectLibraryState): void {
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(state));
    const active = state.projects.find((p) => p.id === state.activeId);
    if (active) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(active.doc));
    }
  } catch {
    // Ignore storage quota errors.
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
