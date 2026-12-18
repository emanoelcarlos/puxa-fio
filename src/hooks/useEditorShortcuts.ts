import { useEffect, type MutableRefObject } from 'react';
import type { CanvasInteractionState, EditorTool, FlipAxis } from '../types/editor';

interface UseEditorShortcutsOptions {
  interactRef: MutableRefObject<CanvasInteractionState>;
  undo: () => void;
  redo: () => void;
  groupSelected: () => void;
  ungroupSelected: () => void;
  deleteSelected: () => void;
  rotateSelected: (deg: number) => void;
  flipSelected: (axis: FlipAxis) => void;
  setTool: (tool: EditorTool) => void;
  onEscape: () => void;
}

export function useEditorShortcuts({
  interactRef,
  undo,
  redo,
  groupSelected,
  ungroupSelected,
  deleteSelected,
  rotateSelected,
  flipSelected,
  setTool,
  onEscape,
}: UseEditorShortcutsOptions): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onEscape();
        return;
      }

      const activeTag = document.activeElement?.tagName;
      if (activeTag && ['INPUT', 'SELECT', 'TEXTAREA'].includes(activeTag)) return;

      const key = e.key.toLowerCase();
      if (e.code === 'Space') {
        interactRef.current.spacePressed = true;
      } else if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        undo();
      } else if ((e.ctrlKey || e.metaKey) && key === 'y') {
        e.preventDefault();
        redo();
      } else if ((e.ctrlKey || e.metaKey) && key === 'g') {
        e.preventDefault();
        if (e.shiftKey) ungroupSelected();
        else groupSelected();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelected();
      } else if (key === 'r') {
        rotateSelected(45);
      } else if (key === 'h') {
        flipSelected('horizontal');
      } else if (key === 'y') {
        flipSelected('vertical');
      } else if (key === 'v' && !e.ctrlKey && !e.metaKey) {
        setTool('select');
      } else if (key === 'w') {
        setTool('wall');
      } else if (key === 'e') {
        setTool('conduit');
      } else if (key === 't') {
        setTool('text');
      } else if (key === 'm') {
        setTool('ruler');
      } else if (key === 'a' && !e.ctrlKey && !e.metaKey) {
        setTool('area');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        interactRef.current.spacePressed = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    interactRef,
    undo,
    redo,
    groupSelected,
    ungroupSelected,
    deleteSelected,
    rotateSelected,
    flipSelected,
    setTool,
    onEscape,
  ]);
}
