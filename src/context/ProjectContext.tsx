import { createContext, useCallback, useContext, useEffect, useReducer, type ReactNode } from 'react';
import { MAX_HISTORY_ENTRIES, STORAGE_KEY } from '../constants/editor';
import { createDefaultExampleProject } from '../constants/exampleProject';
import type { ProjectDocument } from '../types/project';
import { normalizeProjectDocument } from '../utils/normalize';

export type DocumentUpdater = ProjectDocument | ((prev: ProjectDocument) => ProjectDocument);

interface HistoryState {
  doc: ProjectDocument;
  past: ProjectDocument[];
  future: ProjectDocument[];
}

type ProjectAction =
  | { type: 'COMMIT'; updater: DocumentUpdater }
  | { type: 'REPLACE_NO_HISTORY'; updater: DocumentUpdater }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'PUSH_SNAPSHOT'; snapshot: ProjectDocument };

interface ProjectContextValue {
  doc: ProjectDocument;
  commit: (updater: DocumentUpdater) => void;
  replaceNoHistory: (updater: DocumentUpdater) => void;
  pushSnapshot: (snapshot: ProjectDocument) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

function loadInitialDocument(): ProjectDocument {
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

function applyUpdater(doc: ProjectDocument, updater: DocumentUpdater): ProjectDocument {
  return typeof updater === 'function' ? updater(doc) : updater;
}

function projectReducer(state: HistoryState, action: ProjectAction): HistoryState {
  switch (action.type) {
    case 'COMMIT': {
      const nextDoc = applyUpdater(state.doc, action.updater);
      const past = [...state.past, state.doc].slice(-MAX_HISTORY_ENTRIES);
      return { doc: nextDoc, past, future: [] };
    }
    case 'REPLACE_NO_HISTORY': {
      const nextDoc = applyUpdater(state.doc, action.updater);
      return { ...state, doc: nextDoc };
    }
    case 'UNDO': {
      if (state.past.length === 0) return state;
      const prev = state.past[state.past.length - 1];
      return {
        doc: prev,
        past: state.past.slice(0, -1),
        future: [state.doc, ...state.future].slice(0, MAX_HISTORY_ENTRIES),
      };
    }
    case 'REDO': {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return {
        doc: next,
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
    default:
      return state;
  }
}

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [hist, dispatch] = useReducer(projectReducer, null, () => ({
    doc: loadInitialDocument(),
    past: [],
    future: [],
  }));

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(hist.doc));
    } catch {
      // Ignore storage quota errors.
    }
  }, [hist.doc]);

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

  return (
    <ProjectContext.Provider
      value={{
        doc: hist.doc,
        commit,
        replaceNoHistory,
        pushSnapshot,
        undo,
        redo,
        canUndo: hist.past.length > 0,
        canRedo: hist.future.length > 0,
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
