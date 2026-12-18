import { useEffect, useState, type DragEvent, type MouseEvent, type MutableRefObject, type RefObject, type WheelEvent } from 'react';
import { PIXELS_PER_METER } from '../../constants/editor';
import { SYMBOL_CATALOG } from '../../constants/symbolCatalog';
import { useProject } from '../../context/ProjectContext';
import type { CanvasInteractionState, ContextMenuPosition, EditorTool, Point2D, ViewportState } from '../../types/editor';
import type { SelectionRef } from '../../types/project';
import { formatMeters, hitTestElements, snapPointToGrid } from '../../utils/geometry';
import { uid } from '../../utils/id';
import { normalizeConduit, normalizeText, normalizeWall } from '../../utils/normalize';

const TOOL_HINTS: Record<EditorTool, string> = {
  ruler: 'Ruler: click and drag to measure distance in meters',
  area: 'Area: click and drag to measure m²',
  wall: 'Wall: click and drag to draw a wall',
  conduit: 'Conduit: click and drag between two points',
  text: 'Room: click on the plan to place a room label',
  pan: 'Pan: drag the canvas to move the viewport',
  select: 'Drag symbols from the left panel or choose a drawing tool above',
};

interface EditorCanvasProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  viewRef: MutableRefObject<ViewportState>;
  interactRef: MutableRefObject<CanvasInteractionState>;
  tool: EditorTool;
  setTool: (tool: EditorTool) => void;
  selectedItems: SelectionRef[];
  setSelectedItems: (items: SelectionRef[]) => void;
  zoomInput: string;
  setZoomInput: (value: string) => void;
  setZoomLevel: (scale: number, center?: Point2D | null) => void;
  fitToScreen: () => void;
  screenToWorld: (sx: number, sy: number) => Point2D;
  addSymbolAt: (type: string, wx: number, wy: number) => void;
  handleImageFile: (file: File) => void;
  onOpenContextMenu: (pos: ContextMenuPosition) => void;
  onCloseContextMenu: () => void;
  draw: () => void;
  leftHiddenDesktop: boolean;
  rightHiddenDesktop: boolean;
}

export function EditorCanvas({
  canvasRef,
  viewRef,
  interactRef,
  tool,
  setTool,
  selectedItems,
  setSelectedItems,
  zoomInput,
  setZoomInput,
  setZoomLevel,
  fitToScreen,
  screenToWorld,
  addSymbolAt,
  handleImageFile,
  onOpenContextMenu,
  onCloseContextMenu,
  draw,
  leftHiddenDesktop,
  rightHiddenDesktop,
}: EditorCanvasProps) {
  const { doc, commit, replaceNoHistory, pushSnapshot } = useProject();
  const [cursorCoords, setCursorCoords] = useState('0.00m , 0.00m');

  useEffect(() => {
    const resize = () => {
      const canvas = canvasRef.current;
      const parent = canvas?.parentElement;
      if (!canvas || !parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      draw();
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [canvasRef, draw, leftHiddenDesktop, rightHiddenDesktop]);

  useEffect(() => {
    draw();
  }, [draw, selectedItems, tool]);

  const handleMouseDown = (e: MouseEvent<HTMLCanvasElement>) => {
    onCloseContextMenu();
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const rawWorld = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    const snapped = snapPointToGrid(rawWorld, doc.gridStepMeters, doc.snapEnabled);
    const it = interactRef.current;

    if (e.button === 1 || it.tool === 'pan' || it.spacePressed) {
      it.isPanning = true;
      it.dragStartScreen = {
        x: e.clientX - viewRef.current.offsetX,
        y: e.clientY - viewRef.current.offsetY,
      };
      return;
    }
    if (e.button !== 0) return;

    if (it.tool === 'select') {
      const hit = hitTestElements(doc, rawWorld);
      if (hit) {
        const alreadySelected = selectedItems.some((i) => i.id === hit.id && i.kind === hit.kind);
        const nextSelection = e.shiftKey
          ? alreadySelected
            ? selectedItems.filter((i) => !(i.id === hit.id && i.kind === hit.kind))
            : [...selectedItems, hit]
          : alreadySelected
            ? selectedItems
            : [hit];

        setSelectedItems(nextSelection);
        pushSnapshot(doc);
        it.isDragging = true;
        it.dragStartWorld = rawWorld;
        it.dragSnapshot = structuredClone(doc);
      } else {
        if (!e.shiftKey) setSelectedItems([]);
        it.isMarquee = true;
        it.marqueeStart = rawWorld;
        it.marqueeEnd = rawWorld;
      }
      draw();
    } else if (it.tool === 'wall' || it.tool === 'conduit') {
      it.isDrawing = true;
      it.drawStart = snapped;
      it.mouseWorld = snapped;
      draw();
    } else if (it.tool === 'text') {
      const nextText = normalizeText({
        id: uid('txt'),
        x: snapped.x,
        y: snapped.y,
        label: 'ROOM',
        area: '10.0 m²',
      });
      commit((d) => ({ ...d, texts: [...d.texts, nextText] }));
      setSelectedItems([{ id: nextText.id, kind: 'text' }]);
      setTool('select');
    } else if (it.tool === 'ruler') {
      const pt = doc.snapEnabled ? snapped : rawWorld;
      if (it.rulerMeasuring && it.rulerStart) {
        it.rulerEnd = pt;
        it.rulerMeasuring = false;
      } else {
        it.rulerStart = pt;
        it.rulerEnd = pt;
        it.rulerMeasuring = true;
      }
      draw();
    } else if (it.tool === 'area') {
      const pt = doc.snapEnabled ? snapped : rawWorld;
      if (it.areaMeasuring && it.areaStart) {
        it.areaEnd = pt;
        it.areaMeasuring = false;
      } else {
        it.areaStart = pt;
        it.areaEnd = pt;
        it.areaMeasuring = true;
      }
      draw();
    }
  };

  const handleMouseMove = (e: MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const rawWorld = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    const snapped = snapPointToGrid(rawWorld, doc.gridStepMeters, doc.snapEnabled);
    const it = interactRef.current;

    it.mouseWorld = snapped;
    setCursorCoords(
      `${formatMeters(snapped.x / PIXELS_PER_METER)}m , ${formatMeters(snapped.y / PIXELS_PER_METER)}m`
    );

    if (it.isPanning) {
      viewRef.current = {
        ...viewRef.current,
        offsetX: e.clientX - it.dragStartScreen.x,
        offsetY: e.clientY - it.dragStartScreen.y,
      };
      draw();
      return;
    }

    if (it.isDragging && it.dragSnapshot) {
      const dx = rawWorld.x - it.dragStartWorld.x;
      const dy = rawWorld.y - it.dragStartWorld.y;
      const orig = it.dragSnapshot;
      const selKeys = new Set(it.selectedItems.map((i) => `${i.kind}:${i.id}`));

      replaceNoHistory((d) => ({
        ...d,
        symbols: d.symbols.map((s) => {
          if (!selKeys.has(`symbol:${s.id}`)) return s;
          const o = orig.symbols.find((x) => x.id === s.id);
          return o ? { ...s, x: o.x + dx, y: o.y + dy } : s;
        }),
        texts: d.texts.map((t) => {
          if (!selKeys.has(`text:${t.id}`)) return t;
          const o = orig.texts.find((x) => x.id === t.id);
          return o ? { ...t, x: o.x + dx, y: o.y + dy } : t;
        }),
        walls: d.walls.map((w) => {
          if (!selKeys.has(`wall:${w.id}`)) return w;
          const o = orig.walls.find((x) => x.id === w.id);
          return o ? { ...w, x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy } : w;
        }),
        conduits: d.conduits.map((c) => {
          if (!selKeys.has(`conduit:${c.id}`)) return c;
          const o = orig.conduits.find((x) => x.id === c.id);
          return o
            ? { ...c, x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy, cx: o.cx + dx, cy: o.cy + dy }
            : c;
        }),
      }));
      return;
    }

    if (it.isMarquee) {
      it.marqueeEnd = rawWorld;
      draw();
      return;
    }
    if (it.tool === 'ruler' && it.rulerMeasuring) {
      it.rulerEnd = doc.snapEnabled ? snapped : rawWorld;
      draw();
      return;
    }
    if (it.tool === 'area' && it.areaMeasuring) {
      it.areaEnd = doc.snapEnabled ? snapped : rawWorld;
      draw();
      return;
    }
    if (it.isDrawing) draw();
  };

  const handleMouseUp = () => {
    const it = interactRef.current;
    it.isPanning = false;
    it.isDragging = false;
    it.dragSnapshot = null;

    if (it.isMarquee) {
      it.isMarquee = false;
      const minX = Math.min(it.marqueeStart.x, it.marqueeEnd.x);
      const maxX = Math.max(it.marqueeStart.x, it.marqueeEnd.x);
      const minY = Math.min(it.marqueeStart.y, it.marqueeEnd.y);
      const maxY = Math.max(it.marqueeStart.y, it.marqueeEnd.y);
      if (maxX - minX > 5 || maxY - minY > 5) {
        const found: SelectionRef[] = [];
        doc.symbols.forEach((s) => {
          if (s.x >= minX && s.x <= maxX && s.y >= minY && s.y <= maxY) {
            found.push({ id: s.id, kind: 'symbol' });
          }
        });
        doc.texts.forEach((t) => {
          if (t.x >= minX && t.x <= maxX && t.y >= minY && t.y <= maxY) {
            found.push({ id: t.id, kind: 'text' });
          }
        });
        setSelectedItems(found);
      }
      draw();
    }

    if (it.isDrawing) {
      it.isDrawing = false;
      const p1 = it.drawStart;
      const p2 = it.mouseWorld;
      if (p1 && p2 && Math.hypot(p2.x - p1.x, p2.y - p1.y) >= 8) {
        if (it.tool === 'wall') {
          const wall = normalizeWall({
            id: uid('wall'),
            x1: p1.x,
            y1: p1.y,
            x2: p2.x,
            y2: p2.y,
            thickness: 8,
            color: '',
          });
          commit((d) => ({ ...d, walls: [...d.walls, wall] }));
          setSelectedItems([{ id: wall.id, kind: 'wall' }]);
        } else if (it.tool === 'conduit') {
          const conduit = normalizeConduit({
            id: uid('cond'),
            x1: p1.x,
            y1: p1.y,
            x2: p2.x,
            y2: p2.y,
            cx: (p1.x + p2.x) / 2,
            cy: (p1.y + p2.y) / 2 - 18,
            style: 'ceiling',
            circuit: 'C1',
            gauge: '2.5mm²',
            wires: { phase: 1, neutral: 1, ground: 1, returnW: 0 },
          });
          commit((d) => ({ ...d, conduits: [...d.conduits, conduit] }));
          setSelectedItems([{ id: conduit.id, kind: 'conduit' }]);
        }
      }
      draw();
    }
  };

  const handleWheel = (e: WheelEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sens = doc.scrollSensitivity ?? 0.35;
    setZoomLevel(viewRef.current.scale * Math.exp(-e.deltaY * 0.0025 * sens), {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const handleDrop = (e: DragEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const worldPt = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);

    if (e.dataTransfer.files?.length > 0 && e.dataTransfer.files[0].type.startsWith('image/')) {
      handleImageFile(e.dataTransfer.files[0]);
      return;
    }

    const symType = e.dataTransfer.getData('text/plain');
    if (symType && SYMBOL_CATALOG[symType]) {
      addSymbolAt(symType, worldPt.x, worldPt.y);
    }
  };

  return (
    <main className="flex-1 relative bg-slate-50 dark:bg-slate-950 overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onWheel={handleWheel}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        onContextMenu={(e) => {
          e.preventDefault();
          onOpenContextMenu({
            x: Math.min(e.clientX, window.innerWidth - 210),
            y: Math.min(e.clientY, window.innerHeight - 280),
          });
        }}
        className="w-full h-full block touch-none cursor-crosshair"
      />

      {/* Status Hint & Coordinates */}
      <div className="absolute top-2.5 left-2.5 right-2.5 sm:right-auto bg-white/90 dark:bg-slate-900/90 backdrop-blur border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-xl text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 shadow-sm flex items-center gap-2 pointer-events-none">
        <span className="truncate">{TOOL_HINTS[tool]}</span>
        <span className="text-slate-300 dark:text-slate-700">|</span>
        <span className="font-mono text-[11px] text-[#C2410C] dark:text-[#FB923C] shrink-0">
          {cursorCoords}
        </span>
      </div>

      {/* Viewport Zoom & Snap Bar */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 sm:left-4 sm:translate-x-0 flex items-center gap-1 bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-slate-200 dark:border-slate-800 p-1 rounded-xl shadow-md">
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => setZoomLevel(viewRef.current.scale - 0.15)}
          className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-bold"
        >
          −
        </button>
        <input
          type="text"
          aria-label="Zoom level"
          value={zoomInput}
          onChange={(e) => setZoomInput(e.target.value)}
          onBlur={() => {
            const parsed = parseFloat(zoomInput.replace('%', '').replace(',', '.'));
            if (!Number.isNaN(parsed) && parsed > 0) setZoomLevel(parsed / 100);
            else setZoomInput(`${Math.round(viewRef.current.scale * 100)}%`);
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className="w-12 bg-slate-100 dark:bg-slate-800 rounded-lg font-mono text-[11px] font-semibold text-center h-7 outline-none select-text"
        />
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => setZoomLevel(viewRef.current.scale + 0.15)}
          className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-bold"
        >
          +
        </button>
        <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />
        <button
          type="button"
          onClick={fitToScreen}
          className="px-2 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium"
        >
          Fit
        </button>
        <button
          type="button"
          onClick={() => commit((d) => ({ ...d, snapEnabled: !d.snapEnabled }))}
          className={`px-2 h-7 rounded-lg text-[11px] font-semibold ${
            doc.snapEnabled
              ? 'bg-[#EA580C]/15 text-[#C2410C] dark:text-[#FB923C]'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
          }`}
        >
          Snap: {doc.snapEnabled ? 'ON' : 'OFF'}
        </button>
      </div>
    </main>
  );
}
