import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { EMPTY_PROJECT_STATE, PROJECTS_STORAGE_KEY, STORAGE_KEY } from '../constants/editor';
import { ProjectProvider, useProject } from './ProjectContext';

function wrapper({ children }: { children: ReactNode }) {
  return <ProjectProvider>{children}</ProjectProvider>;
}

describe('ProjectContext', () => {
  it('throws when useProject is called outside ProjectProvider', () => {
    expect(() => renderHook(() => useProject())).toThrow(
      'useProject must be used inside a ProjectProvider'
    );
  });

  it('loads saved project from localStorage and supports commit, undo, and redo', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...EMPTY_PROJECT_STATE, projectName: 'Saved Plan' })
    );

    const { result } = renderHook(() => useProject(), { wrapper });
    expect(result.current.doc.projectName).toBe('Saved Plan');
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);

    act(() => {
      result.current.commit((d) => ({ ...d, projectName: 'Renamed Plan' }));
    });

    expect(result.current.doc.projectName).toBe('Renamed Plan');
    expect(result.current.canUndo).toBe(true);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}').projectName).toBe('Renamed Plan');

    act(() => {
      result.current.undo();
    });
    expect(result.current.doc.projectName).toBe('Saved Plan');
    expect(result.current.canRedo).toBe(true);

    act(() => {
      result.current.redo();
    });
    expect(result.current.doc.projectName).toBe('Renamed Plan');
  });

  it('supports replaceNoHistory and pushSnapshot for live drag interactions', () => {
    const { result } = renderHook(() => useProject(), { wrapper });
    const initial = result.current.doc;

    act(() => {
      result.current.pushSnapshot(initial);
      result.current.replaceNoHistory((d) => ({ ...d, projectName: 'Live Drag' }));
    });

    expect(result.current.doc.projectName).toBe('Live Drag');
    expect(result.current.canUndo).toBe(true);

    act(() => {
      result.current.undo();
    });
    expect(result.current.doc.projectName).toBe(initial.projectName);
  });

  it('manages multiple local projects (create, duplicate, rename, switch, delete)', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...EMPTY_PROJECT_STATE, projectName: 'Casa Térrea' })
    );

    const { result } = renderHook(() => useProject(), { wrapper });
    expect(result.current.projects).toHaveLength(1);
    const firstId = result.current.activeProjectId;

    // Cannot delete the only project
    expect(result.current.deleteProject(firstId)).toBe(false);

    // Create a second project
    let secondId = '';
    act(() => {
      secondId = result.current.createProject('Escritório Novo');
    });
    expect(result.current.projects).toHaveLength(2);
    expect(result.current.activeProjectId).toBe(secondId);
    expect(result.current.doc.projectName).toBe('Escritório Novo');

    // Duplicate the second project
    let copyId: string | null = null;
    act(() => {
      copyId = result.current.duplicateProject(secondId);
    });
    expect(copyId).toBeTruthy();
    expect(result.current.projects).toHaveLength(3);
    expect(result.current.doc.projectName).toBe('Escritório Novo (Cópia)');

    // Rename the copy
    act(() => {
      result.current.renameProject(copyId!, 'Loja Centro');
    });
    expect(result.current.doc.projectName).toBe('Loja Centro');

    // Switch back to first project
    act(() => {
      result.current.selectProject(firstId);
    });
    expect(result.current.activeProjectId).toBe(firstId);
    expect(result.current.doc.projectName).toBe('Casa Térrea');

    // Delete active project falls back cleanly to remaining project
    act(() => {
      expect(result.current.deleteProject(firstId)).toBe(true);
    });
    expect(result.current.projects).toHaveLength(2);
    expect(result.current.activeProjectId).not.toBe(firstId);

    const stored = JSON.parse(localStorage.getItem(PROJECTS_STORAGE_KEY) || '{}');
    expect(stored.projects).toHaveLength(2);
  });
});
