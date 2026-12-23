import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type MutableRefObject,
  type PointerEvent,
  type RefObject,
  type WheelEvent,
} from 'react';
import { DEFAULT_LAYER_VISIBILITY, PIXELS_PER_METER } from '../../constants/editor';
import { SYMBOL_CATALOG } from '../../constants/symbolCatalog';
import { useProject } from '../../context/ProjectContext';
import type {
  CanvasInteractionState,
  ContextMenuPosition,
  EditorTool,
  ImageCalibrationState,
  Point2D,
  ViewportState,
} from '../../types/editor';
import type { LayerVisibility, SelectionRef } from '../../types/project';
import { computeSmartGuides } from '../../utils/alignment';
import {
  computePinchTransform,
  computeWallEndByLengthMeters,
  constrainToOrthoAngle,
  expandSelectionWithGroups,
  findNearestElectricalSymbol,
  formatMeters,
  hitTestAnyConduitLabel,
  hitTestAnySymbolLabel,
  hitTestConduitLabel,
  hitTestElements,
  hitTestSelectedHandle,
  hitTestSymbolLabel,
  isElementLocked,
  selectElementsInRect,
  snapPointToGrid,
  snapToWallEndpointOrEdge,
  syncConduitsForMovedSymbols,
} from '../../utils/geometry';
import { uid } from '../../utils/id';
import { normalizeConduit, normalizeDimension, normalizeText, normalizeWall } from '../../utils/normalize';
import { isDxfFile } from '../../utils/dxf';
import { isPdfFile } from '../../utils/pdfImport';
import { CloseIcon, EyeIcon, EyeOffIcon, FitScreenIcon, LayersIcon } from '../common/Icons';
import { FloorTabsBar } from './FloorTabsBar';

const LAYER_OPTIONS: Array<[keyof LayerVisibility, string]> = [
  ['architecture', 'Arquitetura'],
  ['lighting', 'Iluminação'],
  ['outlets', 'Tomadas / Quadros'],
  ['conduits', 'Eletrodutos'],
  ['rooms', 'Cômodos'],
  ['dimensions', 'Cotas'],
  ['images', 'Imagem de Ref.'],
];

const TOOL_HINTS: Partial<Record<EditorTool, string>> = {
  ruler: 'Régua: clique em dois pontos para medir distância em metros (Shift: trava horizontal/vertical)',
  area: 'Área: clique e arraste para medir m²',
  wall: 'Parede: clique para polilinha contínua ou digite metros + Enter (Esc finaliza, Shift trava 45°/90°)',
  conduit: 'Eletroduto: clique e arraste entre dois pontos (Shift: trava 45°/90°)',
  text: 'Cômodo: clique na planta para inserir um rótulo de ambiente',
  pan: 'Mover: arraste um elemento ou o fundo vazio para mover a tela',
};

function lockPointToCardinalAxis(origin: Point2D, target: Point2D): Point2D {
  return Math.abs(target.x - origin.x) >= Math.abs(target.y - origin.y)
    ? { x: target.x, y: origin.y }
    : { x: origin.x, y: target.y };
}

function dedupeSelection(items: SelectionRef[]): SelectionRef[] {
  const seen = new Set<string>();
  const out: SelectionRef[] = [];
  for (const item of items) {
    const key = `${item.kind}:${item.id}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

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
  calibration: ImageCalibrationState | null;
  onUpdateCalibration: (next: ImageCalibrationState | null) => void;
  onApplyCalibration: (realMeters: number) => void;
  highlightedCircuit?: string | null;
  onClearHighlightedCircuit?: () => void;
  onFloorChanged?: () => void;
  showToast?: (msg: string) => void;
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
  calibration,
  onUpdateCalibration,
  onApplyCalibration,
  highlightedCircuit = null,
  onClearHighlightedCircuit,
  onFloorChanged,
  showToast,
}: EditorCanvasProps) {
  const { doc, commit, replaceNoHistory, pushSnapshot } = useProject();
  const [cursorCoords, setCursorCoords] = useState('0.00m , 0.00m');
  const [calibrationInput, setCalibrationInput] = useState('3.00');
  const [measuredAreaRect, setMeasuredAreaRect] = useState<{
    p1: Point2D;
    p2: Point2D;
  } | null>(null);
  const [measuredRulerLine, setMeasuredRulerLine] = useState<{
    p1: Point2D;
    p2: Point2D;
  } | null>(null);
  const [wallLengthDraft, setWallLengthDraft] = useState('');
  const wallLengthDraftRef = useRef('');
  const wallChainOriginRef = useRef<Point2D | null>(null);
  const [layersOpen, setLayersOpen] = useState(false);
  const layersPopoverRef = useRef<HTMLDivElement | null>(null);
  const dragSnapshotPushedRef = useRef(false);
  const drawStartSymbolIdRef = useRef<string | undefined>(undefined);
  const drawEndSymbolIdRef = useRef<string | undefined>(undefined);
  const activeTouchPointersRef = useRef<Map<number, Point2D>>(new Map());
  const isPinchingRef = useRef(false);

  useEffect(() => {
    if (!layersOpen) return;
    const handleOutside = (e: Event) => {
      const target = e.target as Node | null;
      if (layersPopoverRef.current && target && layersPopoverRef.current.contains(target)) return;
      setLayersOpen(false);
    };
    window.addEventListener('pointerdown', handleOutside, true);
    return () => window.removeEventListener('pointerdown', handleOutside, true);
  }, [layersOpen]);

  useEffect(() => {
    if (calibration?.p1 && calibration?.p2) {
      const currentM =
        Math.hypot(calibration.p2.x - calibration.p1.x, calibration.p2.y - calibration.p1.y) /
        PIXELS_PER_METER;
      setCalibrationInput(Math.max(0.1, currentM).toFixed(2));
    }
  }, [calibration?.p1, calibration?.p2]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;

    const resize = () => {
      const rect = parent.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      draw();
    };

    resize();
    window.addEventListener('resize', resize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(resize);
      observer.observe(parent);
    }

    return () => {
      window.removeEventListener('resize', resize);
      observer?.disconnect();
    };
  }, [canvasRef, draw, leftHiddenDesktop, rightHiddenDesktop]);

  useEffect(() => {
    if (tool !== 'wall') {
      wallLengthDraftRef.current = '';
      setWallLengthDraft('');
      wallChainOriginRef.current = null;
      if (interactRef.current.isDrawing) {
        interactRef.current.isDrawing = false;
        interactRef.current.drawStart = null;
      }
    }
    draw();
  }, [draw, interactRef, selectedItems, tool, calibration]);

  // Direct numeric length input while drawing polyline walls (PF-32)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag && ['INPUT', 'SELECT', 'TEXTAREA'].includes(activeTag)) return;

      const it = interactRef.current;
      if (it.tool !== 'wall' || !it.isDrawing || !it.drawStart) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Escape') {
        wallLengthDraftRef.current = '';
        setWallLengthDraft('');
        wallChainOriginRef.current = null;
        it.isDrawing = false;
        it.drawStart = null;
        it.snapTarget = null;
        draw();
        return;
      }

      if (/^[0-9.,]$/.test(e.key)) {
        e.preventDefault();
        const prev = wallLengthDraftRef.current;
        if ((e.key === '.' || e.key === ',') && (prev.includes('.') || prev.includes(','))) {
          return;
        }
        const next = `${prev}${e.key}`.slice(0, 8);
        wallLengthDraftRef.current = next;
        setWallLengthDraft(next);
        return;
      }

      if (e.key === 'Backspace' && wallLengthDraftRef.current.length > 0) {
        e.preventDefault();
        const next = wallLengthDraftRef.current.slice(0, -1);
        wallLengthDraftRef.current = next;
        setWallLengthDraft(next);
        return;
      }

      if (e.key === 'Enter' && wallLengthDraftRef.current.trim().length > 0) {
        e.preventDefault();
        const parsed = parseFloat(wallLengthDraftRef.current.replace(',', '.'));
        if (!Number.isNaN(parsed) && parsed >= 0.05) {
          const p1 = it.drawStart;
          const p2 = computeWallEndByLengthMeters(p1, it.mouseWorld, parsed);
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

          const origin = wallChainOriginRef.current;
          if (origin && Math.hypot(p2.x - origin.x, p2.y - origin.y) <= 4) {
            it.isDrawing = false;
            it.drawStart = null;
            wallChainOriginRef.current = null;
          } else {
            it.drawStart = p2;
            it.mouseWorld = p2;
          }
          draw();
        }
        wallLengthDraftRef.current = '';
        setWallLengthDraft('');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commit, draw, interactRef, setSelectedItems]);

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    onCloseContextMenu();
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (e.pointerType !== 'mouse' || e.button === 0 || e.button === 1) {
      if (typeof canvas.setPointerCapture === 'function') {
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic pointer events without an active pointer ID.
        }
      }
    }

    const rect = canvas.getBoundingClientRect();
    const localPt = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const it = interactRef.current;

    // Track touch pointers for 2-finger pinch zoom & pan (PF-34)
    if (e.pointerType === 'touch') {
      activeTouchPointersRef.current.set(e.pointerId, localPt);
      if (activeTouchPointersRef.current.size >= 2) {
        isPinchingRef.current = true;
        if (it.isDragging && it.dragSnapshot) {
          const snap = it.dragSnapshot;
          replaceNoHistory(() => snap);
        }
        it.isPanning = false;
        it.isDragging = false;
        it.dragSnapshot = null;
        it.isMarquee = false;
        it.isDrawing = false;
        it.drawStart = null;
        it.rulerMeasuring = false;
        it.areaMeasuring = false;
        dragSnapshotPushedRef.current = false;
        draw();
        return;
      }
      if (isPinchingRef.current) return;
    }

    const rawWorld = screenToWorld(localPt.x, localPt.y);
    const snapped = snapPointToGrid(rawWorld, doc.gridStepMeters, doc.snapEnabled);

    if (e.button === 1 || it.spacePressed) {
      it.isPanning = true;
      it.dragStartScreen = {
        x: e.clientX - viewRef.current.offsetX,
        y: e.clientY - viewRef.current.offsetY,
      };
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    if (it.tool === 'pan' && !calibration) {
      const hit = hitTestElements(doc, rawWorld);
      if (hit) {
        const expanded = expandSelectionWithGroups(doc, hit);
        const alreadySelected = expanded.every((member) =>
          selectedItems.some((i) => i.id === member.id && i.kind === member.kind)
        );
        const nextSelection = alreadySelected ? selectedItems : expanded;
        it.selectedItems = nextSelection;
        setSelectedItems(nextSelection);

        const hasUnlocked = nextSelection.some((ref) => !isElementLocked(doc, ref));
        if (hasUnlocked) {
          it.dragHandle = { type: 'move' };
          it.isDragging = true;
          it.dragStartWorld = rawWorld;
          it.dragSnapshot = structuredClone(doc);
          dragSnapshotPushedRef.current = false;
        }
        draw();
        return;
      }

      it.isPanning = true;
      it.dragStartScreen = {
        x: e.clientX - viewRef.current.offsetX,
        y: e.clientY - viewRef.current.offsetY,
      };
      return;
    }

    if (calibration) {
      if (!calibration.p1) {
        const next: ImageCalibrationState = { ...calibration, p1: rawWorld, p2: null };
        it.calibration = next;
        it.mouseWorld = rawWorld;
        onUpdateCalibration(next);
        draw();
      } else if (!calibration.p2) {
        if (Math.hypot(rawWorld.x - calibration.p1.x, rawWorld.y - calibration.p1.y) >= 2) {
          const next: ImageCalibrationState = { ...calibration, p2: rawWorld };
          it.calibration = next;
          onUpdateCalibration(next);
          draw();
        }
      }
      return;
    }

    if (it.tool === 'select') {
      const handle = hitTestSelectedHandle(doc, selectedItems, rawWorld);
      if (handle) {
        it.dragHandle = handle;
        it.isDragging = true;
        it.dragStartWorld = rawWorld;
        it.dragSnapshot = structuredClone(doc);
        dragSnapshotPushedRef.current = false;
        draw();
        return;
      }

      const hit = hitTestElements(doc, rawWorld);
      if (hit) {
        const expanded = expandSelectionWithGroups(doc, hit);
        const expandedKeys = new Set(expanded.map((i) => `${i.kind}:${i.id}`));
        const alreadySelected = expanded.every((member) =>
          selectedItems.some((i) => i.id === member.id && i.kind === member.kind)
        );

        const nextSelection = e.shiftKey
          ? alreadySelected
            ? selectedItems.filter((i) => !expandedKeys.has(`${i.kind}:${i.id}`))
            : dedupeSelection([...selectedItems, ...expanded])
          : alreadySelected
            ? selectedItems
            : expanded;

        it.selectedItems = nextSelection;
        setSelectedItems(nextSelection);

        let nextHandle: CanvasInteractionState['dragHandle'] = { type: 'move' };
        if (!e.shiftKey) {
          if (hit.kind === 'conduit') {
            const cond = doc.conduits.find((c) => c.id === hit.id);
            if (cond && !cond.locked && hitTestConduitLabel(cond, rawWorld)) {
              nextHandle = { type: 'conduit-label', conduitId: cond.id };
            }
          } else if (hit.kind === 'symbol') {
            const sym = doc.symbols.find((s) => s.id === hit.id);
            if (sym && !sym.locked && hitTestSymbolLabel(sym, rawWorld, doc.globalSymbolScale)) {
              nextHandle = { type: 'label', symbolId: sym.id };
            }
          }
        }

        const hasUnlocked = nextSelection.some((ref) => !isElementLocked(doc, ref));
        if (hasUnlocked) {
          it.dragHandle = nextHandle;
          it.isDragging = true;
          it.dragStartWorld = rawWorld;
          it.dragSnapshot = structuredClone(doc);
          dragSnapshotPushedRef.current = false;
        }
        draw();
        return;
      }

      const labelSym = hitTestAnySymbolLabel(doc, rawWorld);
      if (labelSym) {
        const ref: SelectionRef = { id: labelSym.id, kind: 'symbol' };
        const nextSelection = expandSelectionWithGroups(doc, ref);
        it.selectedItems = nextSelection;
        setSelectedItems(nextSelection);
        if (!labelSym.locked) {
          it.dragHandle = { type: 'label', symbolId: labelSym.id };
          it.isDragging = true;
          it.dragStartWorld = rawWorld;
          it.dragSnapshot = structuredClone(doc);
          dragSnapshotPushedRef.current = false;
        }
        draw();
        return;
      }

      const labelCond = hitTestAnyConduitLabel(doc, rawWorld);
      if (labelCond) {
        const ref: SelectionRef = { id: labelCond.id, kind: 'conduit' };
        const nextSelection = expandSelectionWithGroups(doc, ref);
        it.selectedItems = nextSelection;
        setSelectedItems(nextSelection);
        if (!labelCond.locked) {
          it.dragHandle = { type: 'conduit-label', conduitId: labelCond.id };
          it.isDragging = true;
          it.dragStartWorld = rawWorld;
          it.dragSnapshot = structuredClone(doc);
          dragSnapshotPushedRef.current = false;
        }
        draw();
        return;
      }

      if (!e.shiftKey) {
        it.selectedItems = [];
        setSelectedItems([]);
      }
      it.isMarquee = true;
      it.marqueeStart = rawWorld;
      it.marqueeEnd = rawWorld;
      draw();
    } else if (it.tool === 'wall') {
      const wallSnap = snapToWallEndpointOrEdge(doc.walls, rawWorld);
      const clickPt = wallSnap || snapped;
      if (it.isDrawing && it.drawStart) {
        const p2 = e.shiftKey
          ? snapPointToGrid(
              constrainToOrthoAngle(it.drawStart, rawWorld),
              doc.gridStepMeters,
              doc.snapEnabled
            )
          : clickPt;
        if (Math.hypot(p2.x - it.drawStart.x, p2.y - it.drawStart.y) >= 8) {
          const wall = normalizeWall({
            id: uid('wall'),
            x1: it.drawStart.x,
            y1: it.drawStart.y,
            x2: p2.x,
            y2: p2.y,
            thickness: 8,
            color: '',
          });
          commit((d) => ({ ...d, walls: [...d.walls, wall] }));
          setSelectedItems([{ id: wall.id, kind: 'wall' }]);
          const origin = wallChainOriginRef.current;
          if (origin && Math.hypot(p2.x - origin.x, p2.y - origin.y) <= 6) {
            it.isDrawing = false;
            it.drawStart = null;
            wallChainOriginRef.current = null;
          } else {
            it.drawStart = p2;
            it.mouseWorld = p2;
          }
          wallLengthDraftRef.current = '';
          setWallLengthDraft('');
        }
      } else {
        it.isDrawing = true;
        it.drawStart = clickPt;
        it.mouseWorld = clickPt;
        it.snapTarget = wallSnap;
        wallChainOriginRef.current = clickPt;
        wallLengthDraftRef.current = '';
        setWallLengthDraft('');
      }
      drawStartSymbolIdRef.current = undefined;
      drawEndSymbolIdRef.current = undefined;
      draw();
    } else if (it.tool === 'conduit') {
      it.isDrawing = true;
      const snapSym = findNearestElectricalSymbol(doc.symbols, rawWorld);
      drawStartSymbolIdRef.current = snapSym?.id;
      drawEndSymbolIdRef.current = snapSym?.id;
      const startPt = snapSym ? { x: snapSym.x, y: snapSym.y } : snapped;
      it.drawStart = startPt;
      it.mouseWorld = startPt;
      it.snapTarget = snapSym ? { x: snapSym.x, y: snapSym.y } : null;
      draw();
    } else if (it.tool === 'text') {
      const nextText = normalizeText({
        id: uid('txt'),
        x: snapped.x,
        y: snapped.y,
        label: 'AMBIENTE',
        area: '10,0 m²',
      });
      commit((d) => ({ ...d, texts: [...d.texts, nextText] }));
      setSelectedItems([{ id: nextText.id, kind: 'text' }]);
      setTool('select');
    } else if (it.tool === 'ruler') {
      const basePt = doc.snapEnabled ? snapped : rawWorld;
      if (it.rulerMeasuring && it.rulerStart) {
        const pt = e.shiftKey ? lockPointToCardinalAxis(it.rulerStart, basePt) : basePt;
        it.rulerEnd = pt;
        it.rulerMeasuring = false;
        if (Math.hypot(pt.x - it.rulerStart.x, pt.y - it.rulerStart.y) >= 8) {
          setMeasuredRulerLine({ p1: { ...it.rulerStart }, p2: { ...pt } });
        }
      } else {
        it.rulerStart = basePt;
        it.rulerEnd = basePt;
        it.rulerMeasuring = true;
        setMeasuredRulerLine(null);
      }
      draw();
    } else if (it.tool === 'area') {
      const pt = doc.snapEnabled ? snapped : rawWorld;
      if (it.areaMeasuring && it.areaStart) {
        it.areaEnd = pt;
        it.areaMeasuring = false;
        if (Math.abs(pt.x - it.areaStart.x) > 12 && Math.abs(pt.y - it.areaStart.y) > 12) {
          setMeasuredAreaRect({ p1: { ...it.areaStart }, p2: { ...pt } });
        }
      } else {
        it.areaStart = pt;
        it.areaEnd = pt;
        it.areaMeasuring = true;
        setMeasuredAreaRect(null);
      }
      draw();
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const localPt = { x: e.clientX - rect.left, y: e.clientY - rect.top };

    // Handle 2-finger pinch-to-zoom and 2-finger pan (PF-34)
    if (e.pointerType === 'touch' && activeTouchPointersRef.current.has(e.pointerId)) {
      if (activeTouchPointersRef.current.size >= 2) {
        const entries = Array.from(activeTouchPointersRef.current.entries());
        const [id1, prevA] = entries[0];
        const [id2, prevB] = entries[1];
        activeTouchPointersRef.current.set(e.pointerId, localPt);
        const nextA = activeTouchPointersRef.current.get(id1) || prevA;
        const nextB = activeTouchPointersRef.current.get(id2) || prevB;

        const nextView = computePinchTransform(viewRef.current, prevA, prevB, nextA, nextB);
        viewRef.current = nextView;
        setZoomInput(`${Math.round(nextView.scale * 100)}%`);
        draw();
        return;
      }
      activeTouchPointersRef.current.set(e.pointerId, localPt);
      if (isPinchingRef.current) return;
    }

    const rawWorld = screenToWorld(localPt.x, localPt.y);
    const snapped = snapPointToGrid(rawWorld, doc.gridStepMeters, doc.snapEnabled);
    const it = interactRef.current;

    const activeDrawPoint =
      it.isDrawing && it.drawStart && e.shiftKey
        ? snapPointToGrid(
            constrainToOrthoAngle(it.drawStart, rawWorld),
            doc.gridStepMeters,
            doc.snapEnabled
          )
        : snapped;

    if (calibration && calibration.p1 && !calibration.p2 && !it.isPanning) {
      it.mouseWorld = rawWorld;
      setCursorCoords(
        `${formatMeters(rawWorld.x / PIXELS_PER_METER)}m , ${formatMeters(rawWorld.y / PIXELS_PER_METER)}m`
      );
      draw();
      return;
    }

    if (it.tool === 'conduit' && !it.isPanning) {
      const snapSym = findNearestElectricalSymbol(doc.symbols, rawWorld);
      if (snapSym) {
        it.snapTarget = { x: snapSym.x, y: snapSym.y };
        drawEndSymbolIdRef.current = snapSym.id;
        it.mouseWorld = { x: snapSym.x, y: snapSym.y };
      } else {
        it.snapTarget = null;
        drawEndSymbolIdRef.current = undefined;
        it.mouseWorld = activeDrawPoint;
      }
      setCursorCoords(
        `${formatMeters(it.mouseWorld.x / PIXELS_PER_METER)}m , ${formatMeters(it.mouseWorld.y / PIXELS_PER_METER)}m`
      );
      if (!it.isDrawing) draw();
    } else if (it.tool === 'wall' && !it.isPanning) {
      const wallSnap = !e.shiftKey ? snapToWallEndpointOrEdge(doc.walls, rawWorld) : null;
      if (wallSnap) {
        it.snapTarget = wallSnap;
        it.mouseWorld = wallSnap;
      } else {
        it.snapTarget = null;
        it.mouseWorld = activeDrawPoint;
      }
      setCursorCoords(
        `${formatMeters(it.mouseWorld.x / PIXELS_PER_METER)}m , ${formatMeters(it.mouseWorld.y / PIXELS_PER_METER)}m`
      );
      draw();
    } else {
      if (it.snapTarget && !it.isDragging) {
        it.snapTarget = null;
        draw();
      }
      it.mouseWorld = activeDrawPoint;
      setCursorCoords(
        `${formatMeters(activeDrawPoint.x / PIXELS_PER_METER)}m , ${formatMeters(activeDrawPoint.y / PIXELS_PER_METER)}m`
      );
    }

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
      if (!dragSnapshotPushedRef.current && Math.hypot(dx, dy) < 1.5) {
        return;
      }
      if (!dragSnapshotPushedRef.current) {
        pushSnapshot(it.dragSnapshot);
        dragSnapshotPushedRef.current = true;
      }

      const orig = it.dragSnapshot;
      const handle = it.dragHandle;

      if (handle.type === 'rotate') {
        const origSym = orig.symbols.find((s) => s.id === handle.symbolId);
        if (!origSym || origSym.locked) return;
        const rawDeg = (Math.atan2(rawWorld.x - origSym.x, -(rawWorld.y - origSym.y)) * 180) / Math.PI;
        const normalized = ((rawDeg % 360) + 360) % 360;
        const rotation =
          doc.snapEnabled && !e.shiftKey
            ? (Math.round(normalized / 15) * 15) % 360
            : Math.round(normalized) % 360;
        replaceNoHistory((d) => ({
          ...d,
          symbols: d.symbols.map((s) => (s.id === handle.symbolId ? { ...s, rotation } : s)),
        }));
        return;
      }

      if (handle.type === 'label') {
        const origSym = orig.symbols.find((s) => s.id === handle.symbolId);
        if (!origSym || origSym.locked) return;
        replaceNoHistory((d) => ({
          ...d,
          symbols: d.symbols.map((s) =>
            s.id === handle.symbolId
              ? {
                  ...s,
                  labelOffsetX: (origSym.labelOffsetX || 0) + dx,
                  labelOffsetY: (origSym.labelOffsetY || 0) + dy,
                }
              : s
          ),
        }));
        return;
      }

      if (handle.type === 'conduit-label') {
        const origCond = orig.conduits.find((c) => c.id === handle.conduitId);
        if (!origCond || origCond.locked) return;
        replaceNoHistory((d) => ({
          ...d,
          conduits: d.conduits.map((c) =>
            c.id === handle.conduitId
              ? {
                  ...c,
                  labelOffsetX: (origCond.labelOffsetX || 0) + dx,
                  labelOffsetY: (origCond.labelOffsetY || 0) + dy,
                }
              : c
          ),
        }));
        return;
      }

      if (handle.type === 'conduit-control') {
        const origCond = orig.conduits.find((c) => c.id === handle.conduitId);
        if (!origCond || origCond.locked) return;
        replaceNoHistory((d) => ({
          ...d,
          conduits: d.conduits.map((c) =>
            c.id === handle.conduitId
              ? { ...c, cx: origCond.cx + dx, cy: origCond.cy + dy }
              : c
          ),
        }));
        return;
      }

      if (handle.type === 'conduit-p1' || handle.type === 'conduit-p2') {
        const origCond = orig.conduits.find((c) => c.id === handle.conduitId);
        if (!origCond || origCond.locked) return;
        const snapSym = findNearestElectricalSymbol(doc.symbols, rawWorld);
        it.snapTarget = snapSym ? { x: snapSym.x, y: snapSym.y } : null;

        let pt: Point2D;
        if (snapSym) {
          pt = { x: snapSym.x, y: snapSym.y };
        } else {
          const anchor =
            origCond && e.shiftKey
              ? handle.type === 'conduit-p1'
                ? { x: origCond.x2, y: origCond.y2 }
                : { x: origCond.x1, y: origCond.y1 }
              : null;
          const target = anchor ? constrainToOrthoAngle(anchor, rawWorld) : rawWorld;
          pt = doc.snapEnabled ? snapPointToGrid(target, doc.gridStepMeters, true) : target;
        }

        replaceNoHistory((d) => ({
          ...d,
          conduits: d.conduits.map((c) => {
            if (c.id !== handle.conduitId) return c;
            return handle.type === 'conduit-p1'
              ? { ...c, x1: pt.x, y1: pt.y, startSymbolId: snapSym?.id }
              : { ...c, x2: pt.x, y2: pt.y, endSymbolId: snapSym?.id };
          }),
        }));
        return;
      }

      if (handle.type === 'wall-p1' || handle.type === 'wall-p2') {
        const origWall = orig.walls.find((w) => w.id === handle.wallId);
        if (!origWall || origWall.locked) return;
        const anchor =
          origWall && e.shiftKey
            ? handle.type === 'wall-p1'
              ? { x: origWall.x2, y: origWall.y2 }
              : { x: origWall.x1, y: origWall.y1 }
            : null;
        const target = anchor ? constrainToOrthoAngle(anchor, rawWorld) : rawWorld;
        const pt = doc.snapEnabled ? snapPointToGrid(target, doc.gridStepMeters, true) : target;
        replaceNoHistory((d) => ({
          ...d,
          walls: d.walls.map((w) => {
            if (w.id !== handle.wallId) return w;
            return handle.type === 'wall-p1'
              ? { ...w, x1: pt.x, y1: pt.y }
              : { ...w, x2: pt.x, y2: pt.y };
          }),
        }));
        return;
      }

      if (handle.type === 'dim-p1' || handle.type === 'dim-p2') {
        const origDim = (orig.dimensions || []).find((dim) => dim.id === handle.dimId);
        if (!origDim || origDim.locked) return;
        const anchor =
          origDim && e.shiftKey
            ? handle.type === 'dim-p1'
              ? { x: origDim.x2, y: origDim.y2 }
              : { x: origDim.x1, y: origDim.y1 }
            : null;
        const target = anchor ? constrainToOrthoAngle(anchor, rawWorld) : rawWorld;
        const pt = doc.snapEnabled ? snapPointToGrid(target, doc.gridStepMeters, true) : target;
        replaceNoHistory((d) => ({
          ...d,
          dimensions: (d.dimensions || []).map((dim) => {
            if (dim.id !== handle.dimId) return dim;
            return handle.type === 'dim-p1'
              ? { ...dim, x1: pt.x, y1: pt.y }
              : { ...dim, x2: pt.x, y2: pt.y };
          }),
        }));
        return;
      }

      const unlockedSelection = it.selectedItems.filter((ref) => !isElementLocked(orig, ref));
      if (unlockedSelection.length === 0) return;

      const selKeys = new Set(unlockedSelection.map((i) => `${i.kind}:${i.id}`));
      const movedSymbolIds = new Set(
        unlockedSelection.filter((i) => i.kind === 'symbol').map((i) => i.id)
      );
      const movedConduitIds = new Set(
        unlockedSelection.filter((i) => i.kind === 'conduit').map((i) => i.id)
      );

      let effDx = dx;
      let effDy = dy;
      if (doc.snapEnabled && !e.altKey) {
        const guided = computeSmartGuides(orig, unlockedSelection, dx, dy, 6);
        effDx = guided.dx;
        effDy = guided.dy;
        it.smartGuides = guided.guides;
      } else {
        it.smartGuides = [];
      }

      replaceNoHistory((d) => {
        const nextSymbols = d.symbols.map((s) => {
          if (!selKeys.has(`symbol:${s.id}`) || s.locked) return s;
          const o = orig.symbols.find((x) => x.id === s.id);
          return o ? { ...s, x: o.x + effDx, y: o.y + effDy } : s;
        });

        const baseConduits = orig.conduits.map((o) => {
          if (!selKeys.has(`conduit:${o.id}`) || o.locked) return o;
          return {
            ...o,
            x1: o.x1 + effDx,
            y1: o.y1 + effDy,
            x2: o.x2 + effDx,
            y2: o.y2 + effDy,
            cx: o.cx + effDx,
            cy: o.cy + effDy,
          };
        });

        const syncedConduits = syncConduitsForMovedSymbols(
          baseConduits,
          orig.symbols,
          nextSymbols,
          movedSymbolIds,
          movedConduitIds
        );

        return {
          ...d,
          images: d.images.map((img) => {
            if (!selKeys.has(`image:${img.id}`) || img.locked) return img;
            const o = orig.images.find((x) => x.id === img.id);
            return o ? { ...img, x: o.x + effDx, y: o.y + effDy } : img;
          }),
          symbols: nextSymbols,
          texts: d.texts.map((t) => {
            if (!selKeys.has(`text:${t.id}`) || t.locked) return t;
            const o = orig.texts.find((x) => x.id === t.id);
            if (!o) return t;
            return {
              ...t,
              x: o.x + effDx,
              y: o.y + effDy,
              polygon: o.polygon
                ? o.polygon.map((pt) => ({ x: pt.x + effDx, y: pt.y + effDy }))
                : undefined,
            };
          }),
          walls: d.walls.map((w) => {
            if (!selKeys.has(`wall:${w.id}`) || w.locked) return w;
            const o = orig.walls.find((x) => x.id === w.id);
            return o
              ? { ...w, x1: o.x1 + effDx, y1: o.y1 + effDy, x2: o.x2 + effDx, y2: o.y2 + effDy }
              : w;
          }),
          dimensions: (d.dimensions || []).map((dim) => {
            if (!selKeys.has(`dimension:${dim.id}`) || dim.locked) return dim;
            const o = (orig.dimensions || []).find((x) => x.id === dim.id);
            return o
              ? { ...dim, x1: o.x1 + effDx, y1: o.y1 + effDy, x2: o.x2 + effDx, y2: o.y2 + effDy }
              : dim;
          }),
          conduits: syncedConduits,
        };
      });
      return;
    }

    if (it.isMarquee) {
      it.marqueeEnd = rawWorld;
      draw();
      return;
    }
    if (it.tool === 'ruler' && it.rulerMeasuring) {
      const basePt = doc.snapEnabled ? snapped : rawWorld;
      it.rulerEnd =
        e.shiftKey && it.rulerStart ? lockPointToCardinalAxis(it.rulerStart, basePt) : basePt;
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

  const handlePointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (
      canvas &&
      typeof canvas.hasPointerCapture === 'function' &&
      typeof canvas.releasePointerCapture === 'function'
    ) {
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore synthetic pointer events.
      }
    }

    if (e.pointerType === 'touch') {
      activeTouchPointersRef.current.delete(e.pointerId);
      if (isPinchingRef.current) {
        if (activeTouchPointersRef.current.size === 0) {
          isPinchingRef.current = false;
        }
        return;
      }
    }

    const it = interactRef.current;
    it.isPanning = false;
    it.isDragging = false;
    it.dragHandle = { type: 'move' };
    it.dragSnapshot = null;
    it.snapTarget = null;
    it.smartGuides = [];
    dragSnapshotPushedRef.current = false;

    if (it.isMarquee) {
      it.isMarquee = false;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        it.marqueeEnd = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      }
      const minX = Math.min(it.marqueeStart.x, it.marqueeEnd.x);
      const maxX = Math.max(it.marqueeStart.x, it.marqueeEnd.x);
      const minY = Math.min(it.marqueeStart.y, it.marqueeEnd.y);
      const maxY = Math.max(it.marqueeStart.y, it.marqueeEnd.y);
      if (maxX - minX > 4 || maxY - minY > 4) {
        const found = selectElementsInRect(doc, it.marqueeStart, it.marqueeEnd);
        const nextSelection = e.shiftKey
          ? dedupeSelection([...selectedItems, ...found])
          : found;
        it.selectedItems = nextSelection;
        setSelectedItems(nextSelection);
      }
      draw();
    }

    if (it.isDrawing) {
      const p1 = it.drawStart;
      const p2 = it.mouseWorld;
      if (it.tool === 'wall') {
        // Supports both drag-draw and click-click polyline chaining
        if (p1 && p2 && Math.hypot(p2.x - p1.x, p2.y - p1.y) >= 8) {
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
          const origin = wallChainOriginRef.current;
          if (origin && Math.hypot(p2.x - origin.x, p2.y - origin.y) <= 6) {
            it.isDrawing = false;
            it.drawStart = null;
            wallChainOriginRef.current = null;
          } else {
            it.drawStart = p2;
            it.mouseWorld = p2;
          }
          wallLengthDraftRef.current = '';
          setWallLengthDraft('');
        }
        draw();
        return;
      }

      it.isDrawing = false;
      if (p1 && p2 && Math.hypot(p2.x - p1.x, p2.y - p1.y) >= 8 && it.tool === 'conduit') {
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
          gauge: '2,5mm²',
          wires: { phase: 1, neutral: 1, ground: 1, returnW: 0 },
          startSymbolId: drawStartSymbolIdRef.current,
          endSymbolId: drawEndSymbolIdRef.current,
        });
        commit((d) => ({ ...d, conduits: [...d.conduits, conduit] }));
        setSelectedItems([{ id: conduit.id, kind: 'conduit' }]);
      }
      drawStartSymbolIdRef.current = undefined;
      drawEndSymbolIdRef.current = undefined;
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

    if (
      e.dataTransfer.files?.length > 0 &&
      (e.dataTransfer.files[0].type.startsWith('image/') ||
        isPdfFile(e.dataTransfer.files[0]) ||
        isDxfFile(e.dataTransfer.files[0]))
    ) {
      handleImageFile(e.dataTransfer.files[0]);
      return;
    }

    const symType = e.dataTransfer.getData('text/plain');
    if (symType && SYMBOL_CATALOG[symType]) {
      addSymbolAt(symType, worldPt.x, worldPt.y);
    }
  };

  return (
    <main className="flex-1 flex flex-col bg-slate-50 dark:bg-slate-950 overflow-hidden select-none min-w-0">
      <div className="relative flex-1 min-h-0 overflow-hidden">
        <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onDoubleClick={() => {
          const it = interactRef.current;
          if (it.tool === 'wall' && it.isDrawing) {
            it.isDrawing = false;
            it.drawStart = null;
            wallChainOriginRef.current = null;
            wallLengthDraftRef.current = '';
            setWallLengthDraft('');
            draw();
          }
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
          onContextMenu={(e) => {
            e.preventDefault();
            if (interactRef.current.tool === 'wall' && interactRef.current.isDrawing) {
              interactRef.current.isDrawing = false;
              interactRef.current.drawStart = null;
              wallChainOriginRef.current = null;
              wallLengthDraftRef.current = '';
              setWallLengthDraft('');
              draw();
              return;
            }
            onOpenContextMenu({
              x: Math.min(e.clientX, window.innerWidth - 210),
              y: Math.min(e.clientY, window.innerHeight - 280),
            });
          }}
          className={`w-full h-full block touch-none ${
            calibration || tool === 'wall' || tool === 'conduit' || tool === 'ruler' || tool === 'area' || tool === 'text'
              ? 'cursor-crosshair'
              : tool === 'pan'
                ? 'cursor-grab active:cursor-grabbing'
                : 'cursor-default'
          }`}
        />

      {/* Status Hint, Coordinates & Active Circuit Highlight Chip */}
      {(() => {
        const activeHint = calibration
          ? !calibration.p1
            ? 'Calibração: clique no 1º ponto de uma medida conhecida na imagem'
            : !calibration.p2
              ? 'Calibração: clique no 2º ponto para definir a medida conhecida'
              : 'Calibração: informe a medida real em metros para ajustar a escala'
          : TOOL_HINTS[tool] || null;
        return (
          <div className="absolute top-2.5 left-2.5 right-2.5 flex flex-wrap items-center gap-1.5 pointer-events-none">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2.5 py-1 rounded-lg text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 shadow-xs flex items-center gap-2 max-w-full">
              {activeHint && (
                <>
                  <span className="min-w-0 flex-1 truncate">{activeHint}</span>
                  <span className="text-slate-300 dark:text-slate-700 shrink-0">|</span>
                </>
              )}
              <span className="font-mono text-[11px] tabular-nums text-[#C2410C] dark:text-[#FB923C] shrink-0">
                {cursorCoords}
              </span>
            </div>

            {tool === 'wall' && wallLengthDraft && (
              <div className="bg-slate-900 text-white border border-[#EA580C] px-2.5 py-1 rounded-lg text-[11px] font-mono tabular-nums shadow-xs flex items-center gap-1.5">
                <span className="text-slate-300 font-sans">Medida:</span>
                <strong className="text-[#FB923C]">{wallLengthDraft} m</strong>
                <span className="text-[10px] text-slate-400 font-sans">(Enter)</span>
              </div>
            )}

            {tool === 'ruler' && measuredRulerLine && (
              <button
                type="button"
                onClick={() => {
                  const nextDim = normalizeDimension({
                    id: uid('dim'),
                    x1: measuredRulerLine.p1.x,
                    y1: measuredRulerLine.p1.y,
                    x2: measuredRulerLine.p2.x,
                    y2: measuredRulerLine.p2.y,
                    offsetPx: 18,
                  });
                  commit((d) => ({ ...d, dimensions: [...(d.dimensions || []), nextDim] }));
                  setSelectedItems([{ id: nextDim.id, kind: 'dimension' }]);
                  interactRef.current.rulerStart = null;
                  interactRef.current.rulerEnd = null;
                  setMeasuredRulerLine(null);
                  setTool('select');
                  showToast?.('Cota fixada na planta');
                }}
                className="pointer-events-auto bg-[#EA580C] hover:bg-[#C2410C] text-white px-2.5 py-1 rounded-lg text-[11px] font-semibold shadow-xs transition"
              >
                Fixar cota na planta
              </button>
            )}

            {tool === 'area' && measuredAreaRect && (
              <button
                type="button"
                onClick={() => {
                  const minX = Math.min(measuredAreaRect.p1.x, measuredAreaRect.p2.x);
                  const maxX = Math.max(measuredAreaRect.p1.x, measuredAreaRect.p2.x);
                  const minY = Math.min(measuredAreaRect.p1.y, measuredAreaRect.p2.y);
                  const maxY = Math.max(measuredAreaRect.p1.y, measuredAreaRect.p2.y);
                  const wM = (maxX - minX) / PIXELS_PER_METER;
                  const hM = (maxY - minY) / PIXELS_PER_METER;
                  const areaM2 = wM * hM;
                  const perimM = Math.round((2 * (wM + hM)) * 100) / 100;
                  const polygon = [
                    { x: minX, y: minY },
                    { x: maxX, y: minY },
                    { x: maxX, y: maxY },
                    { x: minX, y: maxY },
                  ];
                  const nextText = normalizeText({
                    id: uid('txt'),
                    x: (minX + maxX) / 2,
                    y: (minY + maxY) / 2,
                    label: 'AMBIENTE',
                    area: `${areaM2.toFixed(1).replace('.', ',')} m²`,
                    perimeterMeters: perimM,
                    polygon,
                  });
                  commit((d) => ({ ...d, texts: [...d.texts, nextText] }));
                  setSelectedItems([{ id: nextText.id, kind: 'text' }]);
                  interactRef.current.areaStart = null;
                  interactRef.current.areaEnd = null;
                  setMeasuredAreaRect(null);
                  setTool('select');
                  showToast?.('Cômodo criado com polígono exato');
                }}
                className="pointer-events-auto bg-[#EA580C] hover:bg-[#C2410C] text-white px-2.5 py-1 rounded-lg text-[11px] font-semibold shadow-xs transition"
              >
                Criar cômodo com esta área
              </button>
            )}

            {highlightedCircuit && onClearHighlightedCircuit && (
              <div className="pointer-events-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 pl-2.5 pr-1 py-0.5 rounded-lg text-[11px] text-slate-700 dark:text-slate-200 shadow-xs flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C] shrink-0" />
                <span>
                  Destaque:{' '}
                  <strong className="font-mono text-[#C2410C] dark:text-[#FB923C]">
                    {highlightedCircuit}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={onClearHighlightedCircuit}
                  title="Limpar destaque do circuito (Esc)"
                  aria-label={`Limpar destaque do circuito ${highlightedCircuit}`}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  <CloseIcon className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* 2-Point Image Calibration Prompt */}
      {calibration && calibration.p1 && calibration.p2 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = parseFloat(calibrationInput.replace(',', '.'));
            if (!Number.isNaN(parsed) && parsed > 0) {
              onApplyCalibration(parsed);
            }
          }}
          className="absolute top-14 left-1/2 -translate-x-1/2 w-72 max-w-[calc(100%-1.5rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg p-3.5 space-y-2.5 z-20"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
              Calibrar escala da imagem
            </h3>
            <button
              type="button"
              aria-label="Cancelar calibração"
              onClick={() => onUpdateCalibration(null)}
              className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Distância atual na planta:{' '}
            <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200">
              {formatMeters(
                Math.hypot(
                  calibration.p2.x - calibration.p1.x,
                  calibration.p2.y - calibration.p1.y
                ) / PIXELS_PER_METER
              )}{' '}
              m
            </span>
          </p>
          <div>
            <label
              htmlFor="calibration-real-meters"
              className="block text-[11px] text-slate-600 dark:text-slate-300 mb-1"
            >
              Medida real entre os pontos (m)
            </label>
            <input
              id="calibration-real-meters"
              type="text"
              inputMode="decimal"
              autoFocus
              value={calibrationInput}
              onChange={(e) => setCalibrationInput(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-[#EA580C]/40 select-text"
            />
          </div>
          <div className="flex items-center justify-end gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => onUpdateCalibration(null)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#EA580C] hover:bg-[#C2410C] text-white cursor-pointer transition"
            >
              Aplicar escala
            </button>
          </div>
        </form>
      )}

      {/* Viewport Zoom & Snap Bar */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 sm:left-4 sm:translate-x-0 flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 rounded-xl shadow-sm">
        <button
          type="button"
          aria-label="Diminuir zoom"
          onClick={() => setZoomLevel(viewRef.current.scale - 0.15)}
          className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-bold"
        >
          −
        </button>
        <input
          type="text"
          aria-label="Nível de zoom"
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
          aria-label="Aumentar zoom"
          onClick={() => setZoomLevel(viewRef.current.scale + 0.15)}
          className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-bold"
        >
          +
        </button>
        <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />
        <button
          type="button"
          onClick={fitToScreen}
          title="Centralizar planta na tela"
          aria-label="Centralizar planta"
          className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 shrink-0 flex items-center justify-center transition"
        >
          <FitScreenIcon className="w-3.5 h-3.5 shrink-0" />
        </button>
        <button
          type="button"
          onClick={() => commit((d) => ({ ...d, snapEnabled: !d.snapEnabled }))}
          className={`px-2 h-7 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 ${
            doc.snapEnabled
              ? 'bg-[#EA580C]/15 text-[#C2410C] dark:text-[#FB923C]'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
          }`}
        >
          Grade: {doc.snapEnabled ? 'ON' : 'OFF'}
        </button>

        {/* Live Layers Visibility Popover */}
        {(() => {
          const visibility = doc.layerVisibility ?? DEFAULT_LAYER_VISIBILITY;
          const hiddenCount = Object.values(visibility).filter((v) => v === false).length;
          return (
            <div ref={layersPopoverRef} className="relative shrink-0">
              <button
                type="button"
                aria-label="Camadas visíveis"
                aria-expanded={layersOpen}
                onClick={() => setLayersOpen((v) => !v)}
                className={`px-2 h-7 rounded-lg text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition ${
                  layersOpen || hiddenCount > 0
                    ? 'bg-[#EA580C]/15 text-[#C2410C] dark:text-[#FB923C]'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <LayersIcon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Camadas</span>
                {hiddenCount > 0 && (
                  <span className="font-mono text-[10px]">
                    ({LAYER_OPTIONS.length - hiddenCount}/{LAYER_OPTIONS.length})
                  </span>
                )}
              </button>

              {layersOpen && (
                <div className="absolute bottom-full right-0 mb-2 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg p-1.5 z-30">
                  <div className="px-2 py-1 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 mb-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Camadas
                    </span>
                    {hiddenCount > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          commit((d) => ({ ...d, layerVisibility: { ...DEFAULT_LAYER_VISIBILITY } }))
                        }
                        className="text-[10px] font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline"
                      >
                        Mostrar todas
                      </button>
                    )}
                  </div>
                  <ul className="space-y-0.5">
                    {LAYER_OPTIONS.map(([key, label]) => {
                      const visible = visibility[key] !== false;
                      return (
                        <li key={key}>
                          <button
                            type="button"
                            onClick={() =>
                              commit((d) => ({
                                ...d,
                                layerVisibility: {
                                  ...DEFAULT_LAYER_VISIBILITY,
                                  ...(d.layerVisibility || {}),
                                  [key]: !visible,
                                },
                              }))
                            }
                            className={`w-full px-2 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 transition ${
                              visible
                                ? 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                : 'text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span className={visible ? 'font-medium' : 'line-through'}>{label}</span>
                            {visible ? (
                              <EyeIcon className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                            ) : (
                              <EyeOffIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          );
        })()}
      </div>
      </div>

      <FloorTabsBar onFloorChanged={onFloorChanged} showToast={showToast} />
    </main>
  );
}
