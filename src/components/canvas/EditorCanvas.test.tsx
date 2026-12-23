import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_PROJECT_STATE } from '../../constants/editor';
import { ProjectProvider, useProject } from '../../context/ProjectContext';
import type { CanvasInteractionState, ViewportState } from '../../types/editor';
import type { ProjectDocument, SelectionRef } from '../../types/project';
import { normalizeConduit, normalizeSymbol, normalizeText, normalizeWall } from '../../utils/normalize';
import { loadProjectLibrary } from '../../utils/projectStorage';
import { EditorCanvas } from './EditorCanvas';

function DocObserver({ onDoc }: { onDoc: (doc: ProjectDocument) => void }) {
  const { doc } = useProject();
  onDoc(doc);
  return null;
}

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

describe('EditorCanvas marquee selection', () => {
  it('selects multiple elements (symbols, walls, conduits, texts) by dragging a selection rectangle and supports Shift+drag', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      walls: [normalizeWall({ id: 'w1', x1: 100, y1: 120, x2: 240, y2: 120 })],
      conduits: [
        normalizeConduit({ id: 'c1', x1: 120, y1: 150, x2: 220, y2: 150, cx: 170, cy: 135 }),
      ],
      symbols: [
        normalizeSymbol({ id: 's1', type: 'light_ceiling', x: 140, y: 170 }),
        normalizeSymbol({ id: 's2', type: 'outlet_low', x: 200, y: 170 }),
        normalizeSymbol({ id: 's3', type: 'outlet_high', x: 420, y: 320 }),
      ],
      texts: [normalizeText({ id: 't1', x: 170, y: 200, label: 'SALA' })],
    };

    const canvasRef: { current: HTMLCanvasElement | null } = { current: null };
    const viewRef: { current: ViewportState } = { current: { scale: 1, offsetX: 0, offsetY: 0 } };
    const interactRef = createInteractRef();
    const setSelectedItems = vi.fn();
    const draw = vi.fn();

    const { container, rerender } = render(
      <ProjectProvider initialDoc={doc}>
        <EditorCanvas
          canvasRef={canvasRef}
          viewRef={viewRef}
          interactRef={interactRef}
          tool="select"
          setTool={vi.fn()}
          selectedItems={[]}
          setSelectedItems={setSelectedItems}
          zoomInput="100%"
          setZoomInput={vi.fn()}
          setZoomLevel={vi.fn()}
          fitToScreen={vi.fn()}
          screenToWorld={(sx, sy) => ({ x: sx, y: sy })}
          addSymbolAt={vi.fn()}
          handleImageFile={vi.fn()}
          onOpenContextMenu={vi.fn()}
          onCloseContextMenu={vi.fn()}
          draw={draw}
          leftHiddenDesktop={false}
          rightHiddenDesktop={false}
          calibration={null}
          onUpdateCalibration={vi.fn()}
          onApplyCalibration={vi.fn()}
        />
      </ProjectProvider>
    );

    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    const dispatchPointer = (
      type: 'pointerdown' | 'pointermove' | 'pointerup',
      init: MouseEventInit & { pointerId?: number }
    ) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
      Object.defineProperty(ev, 'pointerId', { value: init.pointerId ?? 1 });
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' });
      fireEvent(canvas, ev);
    };

    // Drag marquee over w1, c1, s1, s2, t1
    dispatchPointer('pointerdown', { clientX: 80, clientY: 90, button: 0, pointerId: 1 });
    expect(interactRef.current.isMarquee).toBe(true);

    dispatchPointer('pointermove', { clientX: 260, clientY: 230, pointerId: 1 });
    expect(interactRef.current.marqueeEnd).toEqual({ x: 260, y: 230 });

    dispatchPointer('pointerup', { clientX: 260, clientY: 230, button: 0, pointerId: 1 });
    expect(interactRef.current.isMarquee).toBe(false);

    const firstSelection = setSelectedItems.mock.calls.at(-1)?.[0] as SelectionRef[];
    expect(firstSelection).toEqual(
      expect.arrayContaining([
        { id: 'w1', kind: 'wall' },
        { id: 'c1', kind: 'conduit' },
        { id: 's1', kind: 'symbol' },
        { id: 's2', kind: 'symbol' },
        { id: 't1', kind: 'text' },
      ])
    );
    expect(firstSelection).not.toContainEqual({ id: 's3', kind: 'symbol' });
    // interactRef.current.selectedItems must already be synced synchronously for immediate redraw
    expect(interactRef.current.selectedItems).toEqual(firstSelection);

    // Shift+drag adds s3 to existing selection
    rerender(
      <ProjectProvider initialDoc={doc}>
        <EditorCanvas
          canvasRef={canvasRef}
          viewRef={viewRef}
          interactRef={interactRef}
          tool="select"
          setTool={vi.fn()}
          selectedItems={firstSelection}
          setSelectedItems={setSelectedItems}
          zoomInput="100%"
          setZoomInput={vi.fn()}
          setZoomLevel={vi.fn()}
          fitToScreen={vi.fn()}
          screenToWorld={(sx, sy) => ({ x: sx, y: sy })}
          addSymbolAt={vi.fn()}
          handleImageFile={vi.fn()}
          onOpenContextMenu={vi.fn()}
          onCloseContextMenu={vi.fn()}
          draw={draw}
          leftHiddenDesktop={false}
          rightHiddenDesktop={false}
          calibration={null}
          onUpdateCalibration={vi.fn()}
          onApplyCalibration={vi.fn()}
        />
      </ProjectProvider>
    );

    dispatchPointer('pointerdown', { clientX: 390, clientY: 290, button: 0, shiftKey: true, pointerId: 2 });
    dispatchPointer('pointermove', { clientX: 460, clientY: 360, shiftKey: true, pointerId: 2 });
    dispatchPointer('pointerup', { clientX: 460, clientY: 360, button: 0, shiftKey: true, pointerId: 2 });

    const secondSelection = setSelectedItems.mock.calls.at(-1)?.[0] as SelectionRef[];
    expect(secondSelection).toContainEqual({ id: 's1', kind: 'symbol' });
    expect(secondSelection).toContainEqual({ id: 's3', kind: 'symbol' });
  });

  it('prevents locked elements from being marquee-selected or dragged on the canvas', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      symbols: [
        normalizeSymbol({ id: 's_locked', type: 'light_ceiling', x: 150, y: 150, locked: true }),
        normalizeSymbol({ id: 's_free', type: 'outlet_low', x: 210, y: 150, locked: false }),
      ],
    };

    const canvasRef: { current: HTMLCanvasElement | null } = { current: null };
    const viewRef: { current: ViewportState } = { current: { scale: 1, offsetX: 0, offsetY: 0 } };
    const interactRef = createInteractRef();
    const setSelectedItems = vi.fn();
    let latestDoc: ProjectDocument = doc;

    const { container } = render(
      <ProjectProvider initialDoc={doc}>
        <DocObserver onDoc={(d) => { latestDoc = d; }} />
        <EditorCanvas
          canvasRef={canvasRef}
          viewRef={viewRef}
          interactRef={interactRef}
          tool="select"
          setTool={vi.fn()}
          selectedItems={[]}
          setSelectedItems={setSelectedItems}
          zoomInput="100%"
          setZoomInput={vi.fn()}
          setZoomLevel={vi.fn()}
          fitToScreen={vi.fn()}
          screenToWorld={(sx, sy) => ({ x: sx, y: sy })}
          addSymbolAt={vi.fn()}
          handleImageFile={vi.fn()}
          onOpenContextMenu={vi.fn()}
          onCloseContextMenu={vi.fn()}
          draw={vi.fn()}
          leftHiddenDesktop={false}
          rightHiddenDesktop={false}
          calibration={null}
          onUpdateCalibration={vi.fn()}
          onApplyCalibration={vi.fn()}
        />
      </ProjectProvider>
    );

    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    const dispatchPointer = (
      type: 'pointerdown' | 'pointermove' | 'pointerup',
      init: MouseEventInit & { pointerId?: number }
    ) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
      Object.defineProperty(ev, 'pointerId', { value: init.pointerId ?? 1 });
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' });
      fireEvent(canvas, ev);
    };

    // Marquee over both s_locked and s_free selects ONLY s_free
    dispatchPointer('pointerdown', { clientX: 100, clientY: 100, button: 0, pointerId: 1 });
    dispatchPointer('pointermove', { clientX: 250, clientY: 200, pointerId: 1 });
    dispatchPointer('pointerup', { clientX: 250, clientY: 200, button: 0, pointerId: 1 });
    expect(setSelectedItems.mock.calls.at(-1)?.[0]).toEqual([{ id: 's_free', kind: 'symbol' }]);

    // Clicking and dragging s_locked selects it (to allow unlocking) but does NOT drag or move it
    dispatchPointer('pointerdown', { clientX: 150, clientY: 150, button: 0, pointerId: 2 });
    expect(interactRef.current.isDragging).toBe(false);
    dispatchPointer('pointermove', { clientX: 250, clientY: 250, pointerId: 2 });
    dispatchPointer('pointerup', { clientX: 250, clientY: 250, button: 0, pointerId: 2 });

    const savedLocked = latestDoc.symbols.find((s) => s.id === 's_locked');
    expect(savedLocked?.x).toBe(150);
    expect(savedLocked?.y).toBe(150);
  });

  it('toggles layer visibility live via the bottom Layers popover and adapts cursor by tool', async () => {
    const user = userEvent.setup();

    const canvasRef: { current: HTMLCanvasElement | null } = { current: null };
    const viewRef: { current: ViewportState } = { current: { scale: 1, offsetX: 0, offsetY: 0 } };
    const interactRef = createInteractRef();

    const { container, rerender } = render(
      <ProjectProvider initialDoc={{ ...EMPTY_PROJECT_STATE }}>
        <EditorCanvas
          canvasRef={canvasRef}
          viewRef={viewRef}
          interactRef={interactRef}
          tool="select"
          setTool={vi.fn()}
          selectedItems={[]}
          setSelectedItems={vi.fn()}
          zoomInput="100%"
          setZoomInput={vi.fn()}
          setZoomLevel={vi.fn()}
          fitToScreen={vi.fn()}
          screenToWorld={(sx, sy) => ({ x: sx, y: sy })}
          addSymbolAt={vi.fn()}
          handleImageFile={vi.fn()}
          onOpenContextMenu={vi.fn()}
          onCloseContextMenu={vi.fn()}
          draw={vi.fn()}
          leftHiddenDesktop={false}
          rightHiddenDesktop={false}
          calibration={null}
          onUpdateCalibration={vi.fn()}
          onApplyCalibration={vi.fn()}
        />
      </ProjectProvider>
    );

    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    expect(canvas.className).toContain('cursor-default');

    // Open live Layers popover and hide lighting
    await user.click(screen.getByRole('button', { name: 'Camadas visíveis' }));
    await user.click(screen.getByRole('button', { name: 'Iluminação' }));
    await waitFor(async () => {
      const lib = await loadProjectLibrary();
      expect(lib.projects[0].doc.layerVisibility.lighting).toBe(false);
    });

    await user.click(screen.getByRole('button', { name: 'Mostrar todas' }));
    await waitFor(async () => {
      const lib = await loadProjectLibrary();
      expect(lib.projects[0].doc.layerVisibility.lighting).toBe(true);
    });

    // Switch tool to wall -> crosshair cursor
    rerender(
      <ProjectProvider initialDoc={{ ...EMPTY_PROJECT_STATE }}>
        <EditorCanvas
          canvasRef={canvasRef}
          viewRef={viewRef}
          interactRef={interactRef}
          tool="wall"
          setTool={vi.fn()}
          selectedItems={[]}
          setSelectedItems={vi.fn()}
          zoomInput="100%"
          setZoomInput={vi.fn()}
          setZoomLevel={vi.fn()}
          fitToScreen={vi.fn()}
          screenToWorld={(sx, sy) => ({ x: sx, y: sy })}
          addSymbolAt={vi.fn()}
          handleImageFile={vi.fn()}
          onOpenContextMenu={vi.fn()}
          onCloseContextMenu={vi.fn()}
          draw={vi.fn()}
          leftHiddenDesktop={false}
          rightHiddenDesktop={false}
          calibration={null}
          onUpdateCalibration={vi.fn()}
          onApplyCalibration={vi.fn()}
        />
      </ProjectProvider>
    );
    expect(canvas.className).toContain('cursor-crosshair');
  });

  it('moves elements when dragging them with the Move (pan) tool and pans the canvas only on empty background', async () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      snapEnabled: false,
      symbols: [normalizeSymbol({ id: 's1', type: 'light_ceiling', x: 150, y: 150 })],
    };

    const canvasRef: { current: HTMLCanvasElement | null } = { current: null };
    const viewRef: { current: ViewportState } = { current: { scale: 1, offsetX: 0, offsetY: 0 } };
    const interactRef = createInteractRef();
    interactRef.current.tool = 'pan';

    const { container } = render(
      <ProjectProvider initialDoc={doc}>
        <EditorCanvas
          canvasRef={canvasRef}
          viewRef={viewRef}
          interactRef={interactRef}
          tool="pan"
          setTool={vi.fn()}
          selectedItems={[]}
          setSelectedItems={vi.fn()}
          zoomInput="100%"
          setZoomInput={vi.fn()}
          setZoomLevel={vi.fn()}
          fitToScreen={vi.fn()}
          screenToWorld={(sx, sy) => ({
            x: (sx - viewRef.current.offsetX) / viewRef.current.scale,
            y: (sy - viewRef.current.offsetY) / viewRef.current.scale,
          })}
          addSymbolAt={vi.fn()}
          handleImageFile={vi.fn()}
          onOpenContextMenu={vi.fn()}
          onCloseContextMenu={vi.fn()}
          draw={vi.fn()}
          leftHiddenDesktop={false}
          rightHiddenDesktop={false}
          calibration={null}
          onUpdateCalibration={vi.fn()}
          onApplyCalibration={vi.fn()}
        />
      </ProjectProvider>
    );

    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    const dispatchPointer = (
      type: 'pointerdown' | 'pointermove' | 'pointerup',
      init: MouseEventInit & { pointerId?: number }
    ) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
      Object.defineProperty(ev, 'pointerId', { value: init.pointerId ?? 1 });
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' });
      fireEvent(canvas, ev);
    };

    // 1. Dragging directly on symbol s1 moves the symbol, NOT the canvas viewport
    dispatchPointer('pointerdown', { clientX: 150, clientY: 150, button: 0, pointerId: 1 });
    expect(interactRef.current.isDragging).toBe(true);
    expect(interactRef.current.isPanning).toBe(false);
    dispatchPointer('pointermove', { clientX: 210, clientY: 190, pointerId: 1 });
    dispatchPointer('pointerup', { clientX: 210, clientY: 190, button: 0, pointerId: 1 });

    await waitFor(async () => {
      const lib = await loadProjectLibrary();
      expect(lib.projects[0].doc.symbols[0].x).toBe(210);
      expect(lib.projects[0].doc.symbols[0].y).toBe(190);
    });
    expect(viewRef.current.offsetX).toBe(0);
    expect(viewRef.current.offsetY).toBe(0);

    // 2. Dragging on empty space pans the canvas viewport
    dispatchPointer('pointerdown', { clientX: 400, clientY: 400, button: 0, pointerId: 2 });
    expect(interactRef.current.isPanning).toBe(true);
    dispatchPointer('pointermove', { clientX: 450, clientY: 430, pointerId: 2 });
    dispatchPointer('pointerup', { clientX: 450, clientY: 430, button: 0, pointerId: 2 });

    expect(viewRef.current.offsetX).toBe(50);
    expect(viewRef.current.offsetY).toBe(30);
  });

  it('displays an active circuit highlight chip on the canvas and clears it on click', async () => {
    const user = userEvent.setup();
    const onClearHighlightedCircuit = vi.fn();

    render(
      <ProjectProvider initialDoc={{ ...EMPTY_PROJECT_STATE }}>
        <EditorCanvas
          canvasRef={{ current: null }}
          viewRef={{ current: { scale: 1, offsetX: 0, offsetY: 0 } }}
          interactRef={createInteractRef()}
          tool="select"
          setTool={vi.fn()}
          selectedItems={[]}
          setSelectedItems={vi.fn()}
          zoomInput="100%"
          setZoomInput={vi.fn()}
          setZoomLevel={vi.fn()}
          fitToScreen={vi.fn()}
          screenToWorld={(sx, sy) => ({ x: sx, y: sy })}
          addSymbolAt={vi.fn()}
          handleImageFile={vi.fn()}
          onOpenContextMenu={vi.fn()}
          onCloseContextMenu={vi.fn()}
          draw={vi.fn()}
          leftHiddenDesktop={false}
          rightHiddenDesktop={false}
          calibration={null}
          onUpdateCalibration={vi.fn()}
          onApplyCalibration={vi.fn()}
          highlightedCircuit="C2"
          onClearHighlightedCircuit={onClearHighlightedCircuit}
        />
      </ProjectProvider>
    );

    expect(screen.getByText('C2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Limpar destaque do circuito C2' }));
    expect(onClearHighlightedCircuit).toHaveBeenCalledTimes(1);
  });

  it('draws continuous polyline walls with direct numeric meter input and ends on Escape (PF-32)', async () => {
    const doc = { ...EMPTY_PROJECT_STATE, snapEnabled: false };
    const canvasRef: { current: HTMLCanvasElement | null } = { current: null };
    const viewRef: { current: ViewportState } = { current: { scale: 1, offsetX: 0, offsetY: 0 } };
    const interactRef = createInteractRef();
    interactRef.current.tool = 'wall';
    let latestDoc: ProjectDocument = doc;

    const { container } = render(
      <ProjectProvider initialDoc={doc}>
        <DocObserver
          onDoc={(d) => {
            latestDoc = d;
          }}
        />
        <EditorCanvas
          canvasRef={canvasRef}
          viewRef={viewRef}
          interactRef={interactRef}
          tool="wall"
          setTool={vi.fn()}
          selectedItems={[]}
          setSelectedItems={vi.fn()}
          zoomInput="100%"
          setZoomInput={vi.fn()}
          setZoomLevel={vi.fn()}
          fitToScreen={vi.fn()}
          screenToWorld={(sx, sy) => ({ x: sx, y: sy })}
          addSymbolAt={vi.fn()}
          handleImageFile={vi.fn()}
          onOpenContextMenu={vi.fn()}
          onCloseContextMenu={vi.fn()}
          draw={vi.fn()}
          leftHiddenDesktop={false}
          rightHiddenDesktop={false}
          calibration={null}
          onUpdateCalibration={vi.fn()}
          onApplyCalibration={vi.fn()}
        />
      </ProjectProvider>
    );

    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    const dispatchPointer = (
      type: 'pointerdown' | 'pointermove' | 'pointerup',
      init: MouseEventInit & { pointerId?: number }
    ) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
      Object.defineProperty(ev, 'pointerId', { value: init.pointerId ?? 1 });
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' });
      fireEvent(canvas, ev);
    };

    // Click start point (100, 100)
    dispatchPointer('pointerdown', { clientX: 100, clientY: 100, button: 0, pointerId: 1 });
    dispatchPointer('pointerup', { clientX: 100, clientY: 100, button: 0, pointerId: 1 });
    expect(interactRef.current.isDrawing).toBe(true);

    // Move cursor to the right (+X) and type "3.5" + Enter -> 3.5m = 210px -> x2 = 310
    dispatchPointer('pointermove', { clientX: 220, clientY: 100, pointerId: 1 });
    fireEvent.keyDown(window, { key: '3' });
    fireEvent.keyDown(window, { key: '.' });
    fireEvent.keyDown(window, { key: '5' });
    expect(screen.getByText('3.5 m')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Enter' });

    await waitFor(() => {
      expect(latestDoc.walls).toHaveLength(1);
    });
    expect(latestDoc.walls[0]).toMatchObject({ x1: 100, y1: 100, x2: 310, y2: 100 });
    // Polyline continues from (310, 100)
    expect(interactRef.current.isDrawing).toBe(true);
    expect(interactRef.current.drawStart).toEqual({ x: 310, y: 100 });

    // Second segment via click at (310, 220)
    dispatchPointer('pointermove', { clientX: 310, clientY: 220, pointerId: 2 });
    dispatchPointer('pointerdown', { clientX: 310, clientY: 220, button: 0, pointerId: 2 });
    dispatchPointer('pointerup', { clientX: 310, clientY: 220, button: 0, pointerId: 2 });

    await waitFor(() => {
      expect(latestDoc.walls).toHaveLength(2);
    });
    expect(latestDoc.walls[1]).toMatchObject({ x1: 310, y1: 100, x2: 310, y2: 220 });

    // Escape finishes the polyline
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(interactRef.current.isDrawing).toBe(false);
    expect(interactRef.current.drawStart).toBeNull();
  });

  it('supports 2-finger pinch-to-zoom and pan without accidentally drawing walls (PF-34)', () => {
    const doc = { ...EMPTY_PROJECT_STATE, snapEnabled: false };
    const canvasRef: { current: HTMLCanvasElement | null } = { current: null };
    const viewRef: { current: ViewportState } = { current: { scale: 1, offsetX: 0, offsetY: 0 } };
    const interactRef = createInteractRef();
    interactRef.current.tool = 'wall';
    const setZoomInput = vi.fn();
    let latestDoc: ProjectDocument = doc;

    const { container } = render(
      <ProjectProvider initialDoc={doc}>
        <DocObserver
          onDoc={(d) => {
            latestDoc = d;
          }}
        />
        <EditorCanvas
          canvasRef={canvasRef}
          viewRef={viewRef}
          interactRef={interactRef}
          tool="wall"
          setTool={vi.fn()}
          selectedItems={[]}
          setSelectedItems={vi.fn()}
          zoomInput="100%"
          setZoomInput={setZoomInput}
          setZoomLevel={vi.fn()}
          fitToScreen={vi.fn()}
          screenToWorld={(sx, sy) => ({
            x: (sx - viewRef.current.offsetX) / viewRef.current.scale,
            y: (sy - viewRef.current.offsetY) / viewRef.current.scale,
          })}
          addSymbolAt={vi.fn()}
          handleImageFile={vi.fn()}
          onOpenContextMenu={vi.fn()}
          onCloseContextMenu={vi.fn()}
          draw={vi.fn()}
          leftHiddenDesktop={false}
          rightHiddenDesktop={false}
          calibration={null}
          onUpdateCalibration={vi.fn()}
          onApplyCalibration={vi.fn()}
        />
      </ProjectProvider>
    );

    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    const dispatchTouch = (
      type: 'pointerdown' | 'pointermove' | 'pointerup',
      pointerId: number,
      clientX: number,
      clientY: number
    ) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 });
      Object.defineProperty(ev, 'pointerId', { value: pointerId });
      Object.defineProperty(ev, 'pointerType', { value: 'touch' });
      fireEvent(canvas, ev);
    };

    // Finger 1 touches down, then Finger 2 touches down -> cancels wall drawing and enters pinch mode
    dispatchTouch('pointerdown', 10, 150, 150);
    dispatchTouch('pointerdown', 11, 250, 150);
    expect(interactRef.current.isDrawing).toBe(false);

    // Spread fingers apart -> zooms in
    dispatchTouch('pointermove', 10, 100, 150);
    dispatchTouch('pointermove', 11, 300, 150);
    expect(viewRef.current.scale).toBeCloseTo(2, 2);
    expect(setZoomInput).toHaveBeenCalledWith('200%');

    // Lift both fingers -> no wall should have been drawn
    dispatchTouch('pointerup', 10, 100, 150);
    dispatchTouch('pointerup', 11, 300, 150);
    expect(latestDoc.walls).toHaveLength(0);
  });

  it('locks the ruler tool to horizontal or vertical alignment when holding Shift', () => {
    const doc = { ...EMPTY_PROJECT_STATE, snapEnabled: false };
    const canvasRef: { current: HTMLCanvasElement | null } = { current: null };
    const viewRef: { current: ViewportState } = { current: { scale: 1, offsetX: 0, offsetY: 0 } };
    const interactRef = createInteractRef();
    interactRef.current.tool = 'ruler';

    const { container } = render(
      <ProjectProvider initialDoc={doc}>
        <EditorCanvas
          canvasRef={canvasRef}
          viewRef={viewRef}
          interactRef={interactRef}
          tool="ruler"
          setTool={vi.fn()}
          selectedItems={[]}
          setSelectedItems={vi.fn()}
          zoomInput="100%"
          setZoomInput={vi.fn()}
          setZoomLevel={vi.fn()}
          fitToScreen={vi.fn()}
          screenToWorld={(sx, sy) => ({ x: sx, y: sy })}
          addSymbolAt={vi.fn()}
          handleImageFile={vi.fn()}
          onOpenContextMenu={vi.fn()}
          onCloseContextMenu={vi.fn()}
          draw={vi.fn()}
          leftHiddenDesktop={false}
          rightHiddenDesktop={false}
          calibration={null}
          onUpdateCalibration={vi.fn()}
          onApplyCalibration={vi.fn()}
        />
      </ProjectProvider>
    );

    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    const dispatchPointer = (
      type: 'pointerdown' | 'pointermove' | 'pointerup',
      init: MouseEventInit & { pointerId?: number }
    ) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
      Object.defineProperty(ev, 'pointerId', { value: init.pointerId ?? 1 });
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' });
      fireEvent(canvas, ev);
    };

    // Start ruler at (100, 100)
    dispatchPointer('pointerdown', { clientX: 100, clientY: 100, button: 0, pointerId: 1 });
    expect(interactRef.current.rulerMeasuring).toBe(true);

    // Move mostly horizontally with Shift -> Y locks to 100
    dispatchPointer('pointermove', { clientX: 250, clientY: 135, shiftKey: true, pointerId: 1 });
    expect(interactRef.current.rulerEnd).toEqual({ x: 250, y: 100 });

    // Move mostly vertically with Shift -> X locks to 100
    dispatchPointer('pointermove', { clientX: 130, clientY: 280, shiftKey: true, pointerId: 1 });
    expect(interactRef.current.rulerEnd).toEqual({ x: 100, y: 280 });

    // Click to finish vertically with Shift -> final point stays locked on X = 100
    dispatchPointer('pointerdown', { clientX: 130, clientY: 280, button: 0, shiftKey: true, pointerId: 2 });
    expect(interactRef.current.rulerMeasuring).toBe(false);
    expect(interactRef.current.rulerEnd).toEqual({ x: 100, y: 280 });
  });
});
