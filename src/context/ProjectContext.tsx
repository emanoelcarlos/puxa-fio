import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { EMPTY_PROJECT_STATE, MAX_HISTORY_ENTRIES } from '../constants/editor';
import type { ProjectDocument } from '../types/project';
import {
  addProjectFloor,
  deleteProjectFloor,
  renameProjectFloor,
  switchProjectFloor,
  syncActiveFloor,
} from '../utils/floors';
import {
  createDefaultProjectLibrary,
  createLibraryFromDoc,
  createProjectRecord,
  loadProjectLibrary,
  saveProjectLibrary,
  type ProjectLibraryState,
  type ProjectRecord,
} from '../utils/projectStorage';

export type DocumentUpdater = ProjectDocument | ((prev: ProjectDocument) => ProjectDocument);

interface WorkspaceState {
  isHydrated: boolean;
  persistVersion: number;
  activeId: string;
  projects: ProjectRecord[];
  doc: ProjectDocument;
  past: ProjectDocument[];
  future: ProjectDocument[];
}

type ProjectAction =
  | { type: 'HYDRATE'; library: ProjectLibraryState }
  | { type: 'COMMIT'; updater: DocumentUpdater }
  | { type: 'REPLACE_NO_HISTORY'; updater: DocumentUpdater }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'PUSH_SNAPSHOT'; snapshot: ProjectDocument }
  | { type: 'SELECT_PROJECT'; id: string }
  | { type: 'CREATE_PROJECT'; record: ProjectRecord }
  | { type: 'DUPLICATE_PROJECT'; sourceId: string; newRecordId: string }
  | { type: 'RENAME_PROJECT'; id: string; name: string }
  | { type: 'DELETE_PROJECT'; id: string };

interface ProjectContextValue {
  doc: ProjectDocument;
  projects: ProjectRecord[];
  activeProjectId: string;
  storageError: string | null;
  commit: (updater: DocumentUpdater) => void;
  replaceNoHistory: (updater: DocumentUpdater) => void;
  pushSnapshot: (snapshot: ProjectDocument) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  selectProject: (id: string) => void;
  createProject: (name?: string, initialDoc?: ProjectDocument) => string;
  duplicateProject: (id: string) => string | null;
  renameProject: (id: string, name: string) => void;
  deleteProject: (id: string) => boolean;
  switchFloor: (floorId: string) => void;
  addFloor: (name?: string, options?: { copyWalls?: boolean }) => void;
  renameFloor: (floorId: string, name: string) => void;
  deleteFloor: (floorId: string) => void;
}

export interface ProjectProviderProps {
  children: ReactNode;
  initialDoc?: Partial<ProjectDocument>;
  initialLibrary?: ProjectLibraryState;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

function applyUpdater(doc: ProjectDocument, updater: DocumentUpdater): ProjectDocument {
  return typeof updater === 'function' ? updater(doc) : updater;
}

function syncActiveRecord(
  projects: ProjectRecord[],
  activeId: string,
  nextDoc: ProjectDocument
): ProjectRecord[] {
  const now = new Date().toISOString();
  return projects.map((p) =>
    p.id === activeId
      ? {
          ...p,
          name: (nextDoc.projectName || EMPTY_PROJECT_STATE.projectName).trim(),
          updatedAt: now,
          doc: nextDoc,
        }
      : p
  );
}

function createInitialState(init: {
  initialDoc?: Partial<ProjectDocument>;
  initialLibrary?: ProjectLibraryState;
}): WorkspaceState {
  const providedLibrary = init.initialLibrary
    ? init.initialLibrary
    : init.initialDoc
      ? createLibraryFromDoc(init.initialDoc)
      : null;

  const lib = providedLibrary ?? createDefaultProjectLibrary();
  const active = lib.projects.find((p) => p.id === lib.activeId) || lib.projects[0];

  return {
    isHydrated: providedLibrary !== null,
    persistVersion: 0,
    activeId: active.id,
    projects: lib.projects,
    doc: active.doc,
    past: [],
    future: [],
  };
}

function projectReducer(state: WorkspaceState, action: ProjectAction): WorkspaceState {
  switch (action.type) {
    case 'HYDRATE': {
      const active =
        action.library.projects.find((p) => p.id === action.library.activeId) ||
        action.library.projects[0];
      return {
        isHydrated: true,
        persistVersion: 0,
        activeId: active.id,
        projects: action.library.projects,
        doc: active.doc,
        past: [],
        future: [],
      };
    }
    case 'COMMIT': {
      const nextDoc = syncActiveFloor(applyUpdater(state.doc, action.updater));
      const past = [...state.past, state.doc].slice(-MAX_HISTORY_ENTRIES);
      return {
        ...state,
        persistVersion: state.persistVersion + 1,
        doc: nextDoc,
        projects: syncActiveRecord(state.projects, state.activeId, nextDoc),
        past,
        future: [],
      };
    }
    case 'REPLACE_NO_HISTORY': {
      const nextDoc = syncActiveFloor(applyUpdater(state.doc, action.updater));
      return {
        ...state,
        persistVersion: state.persistVersion + 1,
        doc: nextDoc,
        projects: syncActiveRecord(state.projects, state.activeId, nextDoc),
      };
    }
    case 'UNDO': {
      if (state.past.length === 0) return state;
      const prev = state.past[state.past.length - 1];
      return {
        ...state,
        persistVersion: state.persistVersion + 1,
        doc: prev,
        projects: syncActiveRecord(state.projects, state.activeId, prev),
        past: state.past.slice(0, -1),
        future: [state.doc, ...state.future].slice(0, MAX_HISTORY_ENTRIES),
      };
    }
    case 'REDO': {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return {
        ...state,
        persistVersion: state.persistVersion + 1,
        doc: next,
        projects: syncActiveRecord(state.projects, state.activeId, next),
        past: [...state.past, state.doc].slice(-MAX_HISTORY_ENTRIES),
        future: state.future.slice(1),
      };
    }
    case 'PUSH_SNAPSHOT': {
      return {
        ...state,
        past: [...state.past, action.snapshot].slice(-MAX_HISTORY_ENTRIES),
        future: [],
      };
    }
    case 'SELECT_PROJECT': {
      if (action.id === state.activeId) return state;
      const target = state.projects.find((p) => p.id === action.id);
      if (!target) return state;
      return {
        ...state,
        persistVersion: state.persistVersion + 1,
        activeId: target.id,
        doc: target.doc,
        past: [],
        future: [],
      };
    }
    case 'CREATE_PROJECT': {
      return {
        ...state,
        persistVersion: state.persistVersion + 1,
        activeId: action.record.id,
        projects: [action.record, ...state.projects],
        doc: action.record.doc,
        past: [],
        future: [],
      };
    }
    case 'DUPLICATE_PROJECT': {
      const source = state.projects.find((p) => p.id === action.sourceId);
      if (!source) return state;
      const copyName = `${source.name} (Cópia)`;
      const copyDoc: ProjectDocument = {
        ...structuredClone(source.doc),
        projectName: copyName,
      };
      const copyRecord: ProjectRecord = {
        id: action.newRecordId,
        name: copyName,
        updatedAt: new Date().toISOString(),
        doc: copyDoc,
      };
      return {
        ...state,
        persistVersion: state.persistVersion + 1,
        activeId: copyRecord.id,
        projects: [copyRecord, ...state.projects],
        doc: copyDoc,
        past: [],
        future: [],
      };
    }
    case 'RENAME_PROJECT': {
      const cleanName = action.name.trim() || EMPTY_PROJECT_STATE.projectName;
      const now = new Date().toISOString();
      const projects = state.projects.map((p) =>
        p.id === action.id
          ? { ...p, name: cleanName, updatedAt: now, doc: { ...p.doc, projectName: cleanName } }
          : p
      );
      const nextDoc =
        action.id === state.activeId ? { ...state.doc, projectName: cleanName } : state.doc;
      return {
        ...state,
        persistVersion: state.persistVersion + 1,
        projects,
        doc: nextDoc,
      };
    }
    case 'DELETE_PROJECT': {
      if (state.projects.length <= 1) return state;
      const remaining = state.projects.filter((p) => p.id !== action.id);
      if (remaining.length === state.projects.length) return state;
      if (action.id === state.activeId) {
        const nextActive = remaining[0];
        return {
          ...state,
          persistVersion: state.persistVersion + 1,
          activeId: nextActive.id,
          projects: remaining,
          doc: nextActive.doc,
          past: [],
          future: [],
        };
      }
      return {
        ...state,
        persistVersion: state.persistVersion + 1,
        projects: remaining,
      };
    }
    default:
      return state;
  }
}

export function ProjectProvider({ children, initialDoc, initialLibrary }: ProjectProviderProps) {
  const [state, dispatch] = useReducer(
    projectReducer,
    { initialDoc, initialLibrary },
    createInitialState
  );
  const [storageError, setStorageError] = useState<string | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (initialDoc || initialLibrary) return;
    let cancelled = false;
    void loadProjectLibrary().then((library) => {
      if (!cancelled) {
        dispatch({ type: 'HYDRATE', library });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialDoc, initialLibrary]);

  useEffect(() => {
    if (!state.isHydrated || state.persistVersion === 0) return;

    const snapshot: ProjectLibraryState = {
      activeId: state.activeId,
      projects: state.projects,
    };

    saveQueueRef.current = saveQueueRef.current
      .then(() => saveProjectLibrary(snapshot))
      .then(() => {
        if (mountedRef.current) {
          setStorageError(null);
        }
      })
      .catch(() => {
        if (mountedRef.current) {
          setStorageError(
            'Não foi possível salvar no navegador (IndexedDB). Exporte um backup JSON.'
          );
        }
      });
  }, [state.isHydrated, state.persistVersion, state.activeId, state.projects]);

  const commit = useCallback((updater: DocumentUpdater) => {
    dispatch({ type: 'COMMIT', updater });
  }, []);

  const replaceNoHistory = useCallback((updater: DocumentUpdater) => {
    dispatch({ type: 'REPLACE_NO_HISTORY', updater });
  }, []);

  const pushSnapshot = useCallback((snapshot: ProjectDocument) => {
    dispatch({ type: 'PUSH_SNAPSHOT', snapshot });
  }, []);

  const undo = useCallback(() => dispatch({ type: 'UNDO' }), []);
  const redo = useCallback(() => dispatch({ type: 'REDO' }), []);

  const selectProject = useCallback((id: string) => {
    dispatch({ type: 'SELECT_PROJECT', id });
  }, []);

  const createProject = useCallback((name?: string, nextDoc?: ProjectDocument): string => {
    const record = createProjectRecord(name, nextDoc);
    dispatch({ type: 'CREATE_PROJECT', record });
    return record.id;
  }, []);

  const duplicateProject = useCallback(
    (id: string): string | null => {
      if (!state.projects.some((p) => p.id === id)) return null;
      const placeholder = createProjectRecord();
      dispatch({ type: 'DUPLICATE_PROJECT', sourceId: id, newRecordId: placeholder.id });
      return placeholder.id;
    },
    [state.projects]
  );

  const renameProject = useCallback((id: string, name: string) => {
    dispatch({ type: 'RENAME_PROJECT', id, name });
  }, []);

  const deleteProject = useCallback(
    (id: string): boolean => {
      if (state.projects.length <= 1 || !state.projects.some((p) => p.id === id)) {
        return false;
      }
      dispatch({ type: 'DELETE_PROJECT', id });
      return true;
    },
    [state.projects]
  );

  const switchFloor = useCallback((floorId: string) => {
    dispatch({ type: 'REPLACE_NO_HISTORY', updater: (d) => switchProjectFloor(d, floorId) });
  }, []);

  const addFloor = useCallback((name?: string, options?: { copyWalls?: boolean }) => {
    dispatch({ type: 'COMMIT', updater: (d) => addProjectFloor(d, name, options) });
  }, []);

  const renameFloor = useCallback((floorId: string, name: string) => {
    dispatch({ type: 'COMMIT', updater: (d) => renameProjectFloor(d, floorId, name) });
  }, []);

  const deleteFloor = useCallback((floorId: string) => {
    dispatch({ type: 'COMMIT', updater: (d) => deleteProjectFloor(d, floorId) });
  }, []);

  if (!state.isHydrated) {
    return null;
  }

  return (
    <ProjectContext.Provider
      value={{
        doc: state.doc,
        projects: state.projects,
        activeProjectId: state.activeId,
        storageError,
        commit,
        replaceNoHistory,
        pushSnapshot,
        undo,
        redo,
        canUndo: state.past.length > 0,
        canRedo: state.future.length > 0,
        selectProject,
        createProject,
        duplicateProject,
        renameProject,
        deleteProject,
        switchFloor,
        addFloor,
        renameFloor,
        deleteFloor,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
}

export function useProject(): ProjectContextValue {
  const ctx = useContext(ProjectContext);
  if (!ctx) {
    throw new Error('useProject must be used inside a ProjectProvider');
  }
  return ctx;
}
