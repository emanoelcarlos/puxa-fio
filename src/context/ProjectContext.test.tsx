import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { EMPTY_PROJECT_STATE, STORAGE_KEY } from '../constants/editor';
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
});
