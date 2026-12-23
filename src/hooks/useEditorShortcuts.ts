import { useEffect, type MutableRefObject } from 'react';
import type { CanvasInteractionState, EditorTool, FlipAxis } from '../types/editor';

interface UseEditorShortcutsOptions {
  interactRef: MutableRefObject<CanvasInteractionState>;
  undo: () => void;
  redo: () => void;
  copySelected: () => void;
  pasteClipboard: () => void;
  duplicateSelected: () => void;
  groupSelected: () => void;
  ungroupSelected: () => void;
  toggleLockSelected?: () => void;
  deleteSelected: () => void;
  moveSelected: (dx: number, dy: number, largeStep: boolean) => void;
  rotateSelected: (deg: number) => void;
  flipSelected: (axis: FlipAxis) => void;
  setTool: (tool: EditorTool) => void;
  onTriggerImage: () => void;
  onEscape: () => void;
}

export function useEditorShortcuts({
  interactRef,
  undo,
  redo,
  copySelected,
  pasteClipboard,
  duplicateSelected,
  groupSelected,
  ungroupSelected,
  toggleLockSelected,
  deleteSelected,
  moveSelected,
  rotateSelected,
  flipSelected,
  setTool,
  onTriggerImage,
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

      if (e.ctrlKey || e.metaKey) {
        if (key === 'z') {
          e.preventDefault();
          if (e.shiftKey) redo();
          else undo();
        } else if (key === 'y') {
          e.preventDefault();
          redo();
        } else if (key === 'c') {
          if (interactRef.current.selectedItems.length > 0) {
            e.preventDefault();
            copySelected();
          }
        } else if (key === 'v') {
          e.preventDefault();
          pasteClipboard();
        } else if (key === 'd') {
          e.preventDefault();
          duplicateSelected();
        } else if (key === 'g') {
          e.preventDefault();
          if (e.shiftKey) ungroupSelected();
          else groupSelected();
        } else if (key === 'l' && toggleLockSelected && interactRef.current.selectedItems.length > 0) {
          e.preventDefault();
          toggleLockSelected();
        }
        return;
      }

      if (e.altKey) return;

      if (e.code === 'Space') {
        e.preventDefault();
        interactRef.current.spacePressed = true;
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (interactRef.current.isDrawing && interactRef.current.tool === 'wall') return;
        e.preventDefault();
        deleteSelected();
      } else if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        if (interactRef.current.selectedItems.length === 0) return;
        e.preventDefault();
        const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        const dy = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
        moveSelected(dx, dy, e.shiftKey);
      } else if (key === 's') {
        setTool('select');
      } else if (key === 'm') {
        setTool('pan');
      } else if (key === 'p') {
        setTool('wall');
      } else if (key === 'e') {
        setTool('conduit');
      } else if (key === 'c') {
        setTool('text');
      } else if (key === 'r') {
        setTool('ruler');
      } else if (key === 'a') {
        setTool('area');
      } else if (key === 'i') {
        onTriggerImage();
      } else if (key === 'g') {
        rotateSelected(45);
      } else if (key === 'h') {
        flipSelected('horizontal');
      } else if (key === 'v') {
        flipSelected('vertical');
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
    copySelected,
    pasteClipboard,
    duplicateSelected,
    groupSelected,
    ungroupSelected,
    toggleLockSelected,
    deleteSelected,
    moveSelected,
    rotateSelected,
    flipSelected,
    setTool,
    onTriggerImage,
    onEscape,
  ]);
}
