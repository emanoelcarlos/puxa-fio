import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CanvasInteractionState } from '../types/editor';
import { useEditorShortcuts } from './useEditorShortcuts';

function createInteractRef(): { current: CanvasInteractionState } {
  return {
    current: {
      tool: 'select',
      selectedItems: [],
      isPanning: false,
      isDragging: false,
      dragHandle: { type: 'move' },
      isDrawing: false,
      isMarquee: false,
      spacePressed: false,
      dragStartScreen: { x: 0, y: 0 },
      dragStartWorld: { x: 0, y: 0 },
      dragSnapshot: null,
      drawStart: null,
      mouseWorld: { x: 0, y: 0 },
      rulerStart: null,
      rulerEnd: null,
      rulerMeasuring: false,
      areaStart: null,
      areaEnd: null,
      areaMeasuring: false,
      marqueeStart: { x: 0, y: 0 },
      marqueeEnd: { x: 0, y: 0 },
      snapTarget: null,
      smartGuides: [],
      calibration: null,
    },
  };
}

describe('useEditorShortcuts', () => {
  it('maps PT-BR tool and transform shortcuts without conflicts', () => {
    const interactRef = createInteractRef();
    const setTool = vi.fn();
    const rotateSelected = vi.fn();
    const flipSelected = vi.fn();
    const onTriggerImage = vi.fn();
    const undo = vi.fn();
    const redo = vi.fn();
    const copySelected = vi.fn();
    const pasteClipboard = vi.fn();
    const duplicateSelected = vi.fn();
    const groupSelected = vi.fn();
    const ungroupSelected = vi.fn();
    const toggleLockSelected = vi.fn();
    const deleteSelected = vi.fn();
    const moveSelected = vi.fn();
    const onEscape = vi.fn();

    renderHook(() =>
      useEditorShortcuts({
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
      })
    );

    const press = (key: string, init: KeyboardEventInit = {}) => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key, ...init }));
    };

    press('s');
    press('m');
    press('p');
    press('e');
    press('c');
    press('r');
    press('a');
    expect(setTool.mock.calls.map((c) => c[0])).toEqual([
      'select',
      'pan',
      'wall',
      'conduit',
      'text',
      'ruler',
      'area',
    ]);

    press('i');
    expect(onTriggerImage).toHaveBeenCalledTimes(1);

    press('g');
    expect(rotateSelected).toHaveBeenCalledWith(45);

    press('h');
    press('v');
    expect(flipSelected).toHaveBeenNthCalledWith(1, 'horizontal');
    expect(flipSelected).toHaveBeenNthCalledWith(2, 'vertical');

    press('z', { ctrlKey: true });
    press('z', { ctrlKey: true, shiftKey: true });
    press('y', { ctrlKey: true });
    expect(undo).toHaveBeenCalledTimes(1);
    expect(redo).toHaveBeenCalledTimes(2);

    press('g', { ctrlKey: true });
    press('g', { ctrlKey: true, shiftKey: true });
    expect(groupSelected).toHaveBeenCalledTimes(1);
    expect(ungroupSelected).toHaveBeenCalledTimes(1);

    // Copy and Lock require selection; Paste & Duplicate fire with Ctrl
    interactRef.current.selectedItems = [{ id: 's1', kind: 'symbol' }];
    press('c', { ctrlKey: true });
    press('v', { ctrlKey: true });
    press('d', { ctrlKey: true });
    press('l', { ctrlKey: true });
    expect(copySelected).toHaveBeenCalledTimes(1);
    expect(pasteClipboard).toHaveBeenCalledTimes(1);
    expect(duplicateSelected).toHaveBeenCalledTimes(1);
    expect(toggleLockSelected).toHaveBeenCalledTimes(1);
  });

  it('ignores single-key tool shortcuts when Ctrl/Cmd/Alt is pressed and still handles Escape inside inputs', () => {
    const interactRef = createInteractRef();
    const setTool = vi.fn();
    const moveSelected = vi.fn();
    const onTriggerImage = vi.fn();
    const onEscape = vi.fn();

    renderHook(() =>
      useEditorShortcuts({
        interactRef,
        undo: vi.fn(),
        redo: vi.fn(),
        copySelected: vi.fn(),
        pasteClipboard: vi.fn(),
        duplicateSelected: vi.fn(),
        groupSelected: vi.fn(),
        ungroupSelected: vi.fn(),
        deleteSelected: vi.fn(),
        moveSelected,
        rotateSelected: vi.fn(),
        flipSelected: vi.fn(),
        setTool,
        onTriggerImage,
        onEscape,
      })
    );

    ['s', 'p', 'c', 'r', 'a', 'm', 'e', 'i'].forEach((key) => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key, metaKey: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key, altKey: true }));
    });
    expect(setTool).not.toHaveBeenCalled();
    expect(onTriggerImage).not.toHaveBeenCalled();

    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's' }));
    expect(setTool).not.toHaveBeenCalled();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onEscape).toHaveBeenCalledTimes(1);
    document.body.removeChild(input);
  });

  it('nudges selected elements with arrow keys and Shift+arrow', () => {
    const interactRef = createInteractRef();
    const moveSelected = vi.fn();

    renderHook(() =>
      useEditorShortcuts({
        interactRef,
        undo: vi.fn(),
        redo: vi.fn(),
        copySelected: vi.fn(),
        pasteClipboard: vi.fn(),
        duplicateSelected: vi.fn(),
        groupSelected: vi.fn(),
        ungroupSelected: vi.fn(),
        deleteSelected: vi.fn(),
        moveSelected,
        rotateSelected: vi.fn(),
        flipSelected: vi.fn(),
        setTool: vi.fn(),
        onTriggerImage: vi.fn(),
        onEscape: vi.fn(),
      })
    );

    // No selection: arrow keys should not trigger moveSelected
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(moveSelected).not.toHaveBeenCalled();

    interactRef.current.selectedItems = [{ id: 's1', kind: 'symbol' }];
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', shiftKey: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true }));

    expect(moveSelected).toHaveBeenNthCalledWith(1, 0, -1, false);
    expect(moveSelected).toHaveBeenNthCalledWith(2, 0, 1, true);
    expect(moveSelected).toHaveBeenNthCalledWith(3, -1, 0, false);
    expect(moveSelected).toHaveBeenNthCalledWith(4, 1, 0, true);
  });
});
