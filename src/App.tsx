import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { renderScene } from './canvas/renderScene';
import { CanvasContextMenu } from './components/canvas/CanvasContextMenu';
import { EditorCanvas } from './components/canvas/EditorCanvas';
import { Toast } from './components/common/Toast';
import { Header } from './components/layout/Header';
import { LeftSidebar } from './components/layout/LeftSidebar';
import { RightSidebar } from './components/layout/RightSidebar';
import { AboutModal } from './components/modals/AboutModal';
import { BudgetModal } from './components/modals/BudgetModal';
import { ExportModal } from './components/modals/ExportModal';
import { PdfImportModal } from './components/modals/PdfImportModal';
import { ProjectsModal } from './components/modals/ProjectsModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { SingleLineModal } from './components/modals/SingleLineModal';
import { DEFAULT_TITLE_BLOCK, EMPTY_PROJECT_STATE, PIXELS_PER_METER } from './constants/editor';
import { createDefaultExampleProject } from './constants/exampleProject';
import { SYMBOL_CATALOG } from './constants/symbolCatalog';
import { ProjectProvider, useProject } from './context/ProjectContext';
import { useEditorShortcuts } from './hooks/useEditorShortcuts';
import { useTheme } from './hooks/useTheme';
import { useToast } from './hooks/useToast';
import type {
  AlignAction,
  CanvasInteractionState,
  ContextMenuPosition,
  EditorTool,
  FlipAxis,
  ImageCalibrationState,
  LayerDirection,
  Point2D,
  ViewportState,
} from './types/editor';
import type { ProjectDocument, ReferenceImageItem, SelectionRef } from './types/project';
import { alignOrDistributeSelection } from './utils/alignment';
import { extractSelectionPayload, pasteClipboardPayload, type ClipboardPayload } from './utils/clipboard';
import { exportProjectDxf, isDxfFile, parseDxfToWalls } from './utils/dxf';
import {
  exportCanvasPng,
  exportProjectCsv,
  exportProjectJson,
  exportProjectSvg,
} from './utils/export';
import {
  calibrateReferenceImageScale,
  CEILING_OR_FLOOR_SYMBOLS,
  getAllLayeredItems,
  getWallOffsetForSymbol,
  isElementLocked,
  snapPointToGrid,
  snapToNearestWall,
  syncConduitsForMovedSymbols,
} from './utils/geometry';
import { uid } from './utils/id';
import { getProjectFloors } from './utils/floors';
import { normalizeProjectDocument, normalizeSymbol } from './utils/normalize';
import { exportProjectPdf } from './utils/pdfExport';
import { isPdfFile, loadPdfDocument, type PdfDocumentHandle } from './utils/pdfImport';

function createInitialInteractionState(): CanvasInteractionState {
  return {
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
  };
}

function EditorWorkspace() {
  const { doc, commit, undo, redo, storageError } = useProject();
  const { isDark, setIsDark } = useTheme();
  const { toastMessage, showToast } = useToast();

  useEffect(() => {
    if (storageError) {
      showToast(storageError);
    }
  }, [storageError, showToast]);

  const [tool, setTool] = useState<EditorTool>('select');
  const [selectedItems, setSelectedItems] = useState<SelectionRef[]>([]);
  const [leftOpenMobile, setLeftOpenMobile] = useState(false);
  const [rightOpenMobile, setRightOpenMobile] = useState(false);
  const [leftHiddenDesktop, setLeftHiddenDesktop] = useState(false);
  const [rightHiddenDesktop, setRightHiddenDesktop] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [singleLineOpen, setSingleLineOpen] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [includeBomPng, setIncludeBomPng] = useState(true);
  const [bomByRoomPng, setBomByRoomPng] = useState(false);
  const [includeLegendPng, setIncludeLegendPng] = useState(true);
  const [includeTitleBlockPng, setIncludeTitleBlockPng] = useState(false);
  const [zoomInput, setZoomInput] = useState('100%');
  const [contextMenu, setContextMenu] = useState<ContextMenuPosition | null>(null);
  const [hasClipboard, setHasClipboard] = useState(false);
  const [highlightedCircuit, setHighlightedCircuit] = useState<string | null>(null);
  const [calibration, setCalibration] = useState<ImageCalibrationState | null>(null);
  const [pendingPdf, setPendingPdf] = useState<PdfDocumentHandle | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const imageCacheRef = useRef<Record<string, HTMLImageElement>>({});
  const clipboardRef = useRef<{ payload: ClipboardPayload; pasteCount: number } | null>(null);
  const viewRef = useRef<ViewportState>({ scale: 1.0, offsetX: 60, offsetY: 50 });
  const interactRef = useRef<CanvasInteractionState>(createInitialInteractionState());
  const pendingFitRef = useRef(true);

  useEffect(() => {
    interactRef.current.tool = tool;
  }, [tool]);

  useEffect(() => {
    interactRef.current.calibration = calibration;
  }, [calibration]);

  useEffect(() => {
    if (calibration && !doc.images.some((img) => img.id === calibration.imageId)) {
      setCalibration(null);
    }
  }, [calibration, doc.images]);

  useEffect(() => {
    setSelectedItems((prev) => {
      if (prev.length === 0) return prev;
      const valid = prev.filter((ref) => {
        switch (ref.kind) {
          case 'symbol':
            return doc.symbols.some((x) => x.id === ref.id);
          case 'wall':
            return doc.walls.some((x) => x.id === ref.id);
          case 'conduit':
            return doc.conduits.some((x) => x.id === ref.id);
          case 'text':
            return doc.texts.some((x) => x.id === ref.id);
          case 'image':
            return doc.images.some((x) => x.id === ref.id);
          case 'dimension':
            return (doc.dimensions || []).some((x) => x.id === ref.id);
        }
      });
      return valid.length === prev.length ? prev : valid;
    });
  }, [doc]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    renderScene(
      ctx,
      canvas.width / dpr,
      canvas.height / dpr,
      doc,
      viewRef.current,
      interactRef.current,
      isDark,
      imageCacheRef,
      draw,
      highlightedCircuit
    );
  }, [doc, isDark, highlightedCircuit]);

  useEffect(() => {
    interactRef.current.selectedItems = selectedItems;
    draw();
  }, [selectedItems, draw]);

  const screenToWorld = useCallback(
    (sx: number, sy: number): Point2D => ({
      x: (sx - viewRef.current.offsetX) / viewRef.current.scale,
      y: (sy - viewRef.current.offsetY) / viewRef.current.scale,
    }),
    []
  );

  const setZoomLevel = useCallback(
    (nextScale: number, center: Point2D | null = null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const clamped = Math.max(0.15, Math.min(4.0, nextScale));
      const rect = canvas.getBoundingClientRect();
      const cx = center ? center.x : rect.width / 2;
      const cy = center ? center.y : rect.height / 2;
      const before = screenToWorld(cx, cy);
      viewRef.current = {
        scale: clamped,
        offsetX: cx - before.x * clamped,
        offsetY: cy - before.y * clamped,
      };
      setZoomInput(`${Math.round(clamped * 100)}%`);
      draw();
    },
    [draw, screenToWorld]
  );

  const fitToScreen = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    const expand = (x: number, y: number, pad = 0) => {
      minX = Math.min(minX, x - pad);
      minY = Math.min(minY, y - pad);
      maxX = Math.max(maxX, x + pad);
      maxY = Math.max(maxY, y + pad);
    };

    doc.walls.forEach((w) => {
      expand(w.x1, w.y1, 6);
      expand(w.x2, w.y2, 6);
    });
    doc.symbols.forEach((s) => expand(s.x, s.y, 30));
    doc.texts.forEach((t) => expand(t.x, t.y, 50));
    (doc.dimensions || []).forEach((d) => {
      expand(d.x1, d.y1, 24);
      expand(d.x2, d.y2, 24);
    });

    if (!Number.isFinite(minX)) {
      viewRef.current = { scale: 1, offsetX: 60, offsetY: 50 };
      setZoomInput('100%');
      draw();
      return;
    }

    const cw = Math.max(40, maxX - minX);
    const ch = Math.max(40, maxY - minY);
    const padX = Math.min(96, Math.max(32, rect.width * 0.1));
    const padY = Math.min(120, Math.max(88, rect.height * 0.14));
    const availW = Math.max(40, rect.width - padX);
    const availH = Math.max(40, rect.height - padY);
    const scale = Math.max(0.15, Math.min(3.0, Math.min(availW / cw, availH / ch)));
    viewRef.current = {
      scale,
      offsetX: rect.width / 2 - ((minX + maxX) / 2) * scale,
      offsetY: rect.height / 2 - ((minY + maxY) / 2) * scale,
    };
    setZoomInput(`${Math.round(scale * 100)}%`);
    draw();
  }, [doc, draw]);

  useEffect(() => {
    if (!pendingFitRef.current) return;
    const raf = window.requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pendingFitRef.current = false;
        fitToScreen();
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [doc, fitToScreen]);

  const addSymbolAt = useCallback(
    (type: string, wx: number, wy: number) => {
      const meta = SYMBOL_CATALOG[type];
      if (!meta) return;

      let pos = snapPointToGrid({ x: wx, y: wy }, doc.gridStepMeters, doc.snapEnabled);
      let rotation = 0;

      if (type === 'door' || type === 'window') {
        const ws = snapToNearestWall(doc.walls, wx, wy, 26);
        if (ws) {
          pos = { x: ws.x, y: ws.y };
          rotation = ws.rotation;
        }
      } else if (!meta.isArch && !CEILING_OR_FLOOR_SYMBOLS.has(type)) {
        const ws = snapToNearestWall(doc.walls, wx, wy, 24);
        if (ws) {
          const adjusted = getWallOffsetForSymbol(type, ws, wx, wy);
          pos = { x: adjusted.x, y: adjusted.y };
          rotation = adjusted.rotation;
        }
      }

      const nextSymbol = normalizeSymbol({
        id: uid('sym'),
        type,
        x: pos.x,
        y: pos.y,
        rotation,
        scale: 1.0,
        circuit: meta.defaultCircuit,
        power: meta.defaultPower,
        command: meta.defaultCmd,
        btu: type === 'ac_point' ? '12.000 BTU' : '',
      });

      commit((d) => ({ ...d, symbols: [...d.symbols, nextSymbol] }));
      setSelectedItems([{ id: nextSymbol.id, kind: 'symbol' }]);
    },
    [doc.gridStepMeters, doc.snapEnabled, doc.walls, commit]
  );

  const copySelected = useCallback(() => {
    const payload = extractSelectionPayload(doc, selectedItems);
    if (!payload) return;
    clipboardRef.current = { payload, pasteCount: 0 };
    setHasClipboard(true);
    showToast('Elemento(s) copiado(s)');
  }, [doc, selectedItems, showToast]);

  const pasteClipboard = useCallback(() => {
    const entry = clipboardRef.current;
    if (!entry) return;
    entry.pasteCount += 1;
    const { nextDoc, newSelection } = pasteClipboardPayload(
      doc,
      entry.payload,
      entry.pasteCount * 20
    );
    commit(nextDoc);
    setSelectedItems(newSelection);
    showToast('Elemento(s) colado(s)');
  }, [doc, commit, showToast]);

  const duplicateSelected = useCallback(() => {
    const payload = extractSelectionPayload(doc, selectedItems);
    if (!payload) return;
    const { nextDoc, newSelection } = pasteClipboardPayload(doc, payload, 20);
    commit(nextDoc);
    setSelectedItems(newSelection);
    showToast('Elemento(s) duplicado(s)');
  }, [doc, selectedItems, commit, showToast]);

  const deleteSelected = useCallback(() => {
    if (selectedItems.length === 0) return;
    const deletable = selectedItems.filter((ref) => !isElementLocked(doc, ref));
    if (deletable.length === 0) {
      showToast('Elemento(s) bloqueado(s): desbloqueie antes de excluir');
      return;
    }
    const toDelete = new Set(deletable.map((i) => `${i.kind}:${i.id}`));
    const deletedSymbolIds = new Set(
      deletable.filter((i) => i.kind === 'symbol').map((i) => i.id)
    );
    commit((d) => ({
      ...d,
      symbols: d.symbols.filter((s) => !toDelete.has(`symbol:${s.id}`)),
      walls: d.walls.filter((w) => !toDelete.has(`wall:${w.id}`)),
      conduits: d.conduits
        .filter((c) => !toDelete.has(`conduit:${c.id}`))
        .map((c) => ({
          ...c,
          startSymbolId:
            c.startSymbolId && deletedSymbolIds.has(c.startSymbolId) ? undefined : c.startSymbolId,
          endSymbolId:
            c.endSymbolId && deletedSymbolIds.has(c.endSymbolId) ? undefined : c.endSymbolId,
        })),
      texts: d.texts.filter((t) => !toDelete.has(`text:${t.id}`)),
      images: d.images.filter((img) => !toDelete.has(`image:${img.id}`)),
      dimensions: (d.dimensions || []).filter((dim) => !toDelete.has(`dimension:${dim.id}`)),
      groups: d.groups
        .map((g) => ({
          ...g,
          members: g.members.filter((m) => !toDelete.has(`${m.kind}:${m.id}`)),
        }))
        .filter((g) => g.members.length > 1),
    }));
    const remaining = selectedItems.filter((ref) => !toDelete.has(`${ref.kind}:${ref.id}`));
    setSelectedItems(remaining);
    showToast(
      remaining.length > 0
        ? 'Itens desbloqueados excluídos (itens bloqueados mantidos)'
        : 'Elemento(s) excluído(s)'
    );
  }, [doc, selectedItems, commit, showToast]);

  const moveSelected = useCallback(
    (dirX: number, dirY: number, largeStep: boolean) => {
      if (selectedItems.length === 0) return;
      const movable = selectedItems.filter((ref) => !isElementLocked(doc, ref));
      if (movable.length === 0) return;

      const gridStepPx = Math.round((doc.gridStepMeters || 0.25) * PIXELS_PER_METER);
      const step = largeStep ? Math.max(15, gridStepPx) : 3;
      const dx = dirX * step;
      const dy = dirY * step;
      const selKeys = new Set(movable.map((i) => `${i.kind}:${i.id}`));
      const movedSymbolIds = new Set(
        movable.filter((i) => i.kind === 'symbol').map((i) => i.id)
      );
      const movedConduitIds = new Set(
        movable.filter((i) => i.kind === 'conduit').map((i) => i.id)
      );

      commit((d) => {
        const nextSymbols = d.symbols.map((s) =>
          selKeys.has(`symbol:${s.id}`) && !s.locked ? { ...s, x: s.x + dx, y: s.y + dy } : s
        );
        const movedConduits = d.conduits.map((c) =>
          selKeys.has(`conduit:${c.id}`) && !c.locked
            ? {
                ...c,
                x1: c.x1 + dx,
                y1: c.y1 + dy,
                x2: c.x2 + dx,
                y2: c.y2 + dy,
                cx: c.cx + dx,
                cy: c.cy + dy,
              }
            : c
        );
        const syncedConduits = syncConduitsForMovedSymbols(
          movedConduits,
          d.symbols,
          nextSymbols,
          movedSymbolIds,
          movedConduitIds
        );

        return {
          ...d,
          images: d.images.map((img) =>
            selKeys.has(`image:${img.id}`) && !img.locked ? { ...img, x: img.x + dx, y: img.y + dy } : img
          ),
          symbols: nextSymbols,
          texts: d.texts.map((t) =>
            selKeys.has(`text:${t.id}`) && !t.locked ? { ...t, x: t.x + dx, y: t.y + dy } : t
          ),
          walls: d.walls.map((w) =>
            selKeys.has(`wall:${w.id}`) && !w.locked
              ? { ...w, x1: w.x1 + dx, y1: w.y1 + dy, x2: w.x2 + dx, y2: w.y2 + dy }
              : w
          ),
          dimensions: (d.dimensions || []).map((dim) =>
            selKeys.has(`dimension:${dim.id}`) && !dim.locked
              ? { ...dim, x1: dim.x1 + dx, y1: dim.y1 + dy, x2: dim.x2 + dx, y2: dim.y2 + dy }
              : dim
          ),
          conduits: syncedConduits,
        };
      });
    },
    [doc, selectedItems, commit]
  );

  const rotateSelected = useCallback(
    (deg: number) => {
      if (selectedItems.length === 0) return;
      const ids = new Set(selectedItems.filter((i) => i.kind === 'symbol').map((i) => i.id));
      commit((d) => ({
        ...d,
        symbols: d.symbols.map((s) =>
          ids.has(s.id) && !s.locked ? { ...s, rotation: ((s.rotation || 0) + deg + 360) % 360 } : s
        ),
      }));
    },
    [selectedItems, commit]
  );

  const flipSelected = useCallback(
    (axis: FlipAxis) => {
      if (selectedItems.length === 0) return;
      const ids = new Set(selectedItems.filter((i) => i.kind === 'symbol').map((i) => i.id));
      const prop = axis === 'horizontal' ? 'flipX' : 'flipY';
      commit((d) => ({
        ...d,
        symbols: d.symbols.map((s) => (ids.has(s.id) && !s.locked ? { ...s, [prop]: !s[prop] } : s)),
      }));
    },
    [selectedItems, commit]
  );

  const toggleLockSelected = useCallback(() => {
    if (selectedItems.length === 0) return;
    const allLocked = selectedItems.every((ref) => isElementLocked(doc, ref));
    const nextLocked = !allLocked;
    const keys = new Set(selectedItems.map((i) => `${i.kind}:${i.id}`));

    commit((d) => ({
      ...d,
      symbols: d.symbols.map((s) => (keys.has(`symbol:${s.id}`) ? { ...s, locked: nextLocked } : s)),
      walls: d.walls.map((w) => (keys.has(`wall:${w.id}`) ? { ...w, locked: nextLocked } : w)),
      conduits: d.conduits.map((c) => (keys.has(`conduit:${c.id}`) ? { ...c, locked: nextLocked } : c)),
      texts: d.texts.map((t) => (keys.has(`text:${t.id}`) ? { ...t, locked: nextLocked } : t)),
      images: d.images.map((img) => (keys.has(`image:${img.id}`) ? { ...img, locked: nextLocked } : img)),
      dimensions: (d.dimensions || []).map((dim) =>
        keys.has(`dimension:${dim.id}`) ? { ...dim, locked: nextLocked } : dim
      ),
    }));
    showToast(nextLocked ? 'Elemento(s) bloqueado(s)' : 'Elemento(s) desbloqueado(s)');
  }, [doc, selectedItems, commit, showToast]);

  const unlockAllElements = useCallback(() => {
    commit((d) => ({
      ...d,
      symbols: d.symbols.map((s) => (s.locked ? { ...s, locked: false } : s)),
      walls: d.walls.map((w) => (w.locked ? { ...w, locked: false } : w)),
      conduits: d.conduits.map((c) => (c.locked ? { ...c, locked: false } : c)),
      texts: d.texts.map((t) => (t.locked ? { ...t, locked: false } : t)),
      images: d.images.map((img) => (img.locked ? { ...img, locked: false } : img)),
      dimensions: (d.dimensions || []).map((dim) => (dim.locked ? { ...dim, locked: false } : dim)),
    }));
    showToast('Todos os elementos foram desbloqueados');
  }, [commit, showToast]);

  const alignSelected = useCallback(
    (action: AlignAction) => {
      if (selectedItems.length < 2) return;
      commit((d) => alignOrDistributeSelection(d, selectedItems, action));
    },
    [selectedItems, commit]
  );

  const groupSelected = useCallback(() => {
    if (selectedItems.length < 2) {
      showToast('Selecione 2 ou mais itens para agrupar');
      return;
    }
    commit((d) => ({
      ...d,
      groups: [...d.groups, { id: uid('grp'), members: selectedItems.map((i) => ({ ...i })) }],
    }));
    showToast('Itens agrupados');
  }, [selectedItems, commit, showToast]);

  const ungroupSelected = useCallback(() => {
    const keys = new Set(selectedItems.map((i) => `${i.kind}:${i.id}`));
    commit((d) => ({
      ...d,
      groups: d.groups.filter((g) => !g.members.some((m) => keys.has(`${m.kind}:${m.id}`))),
    }));
    showToast('Grupo desfeito');
  }, [selectedItems, commit, showToast]);

  const changeSelectedLayer = useCallback(
    (direction: LayerDirection) => {
      if (selectedItems.length === 0) return;
      commit((d) => {
        const keys = new Set(selectedItems.map((i) => `${i.kind}:${i.id}`));
        const ordered = getAllLayeredItems(d).map((entry, idx) => ({
          key: `${entry.kind}:${entry.item.id}`,
          z: idx * 10,
        }));

        ordered.forEach((entry) => {
          if (!keys.has(entry.key)) return;
          if (direction === 'top') entry.z = 99999;
          else if (direction === 'bottom') entry.z = -99999;
          else if (direction === 'up') entry.z += 15;
          else entry.z -= 15;
        });

        ordered.sort((a, b) => a.z - b.z);
        const zMap = new Map<string, number>();
        ordered.forEach((entry, idx) => zMap.set(entry.key, idx * 10));

        const withZ = <T extends { id: string; zIndex?: number }>(kind: string, items: T[]): T[] =>
          items
            .map((item) => ({ ...item, zIndex: zMap.get(`${kind}:${item.id}`) ?? item.zIndex }))
            .sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));

        return {
          ...d,
          images: withZ('image', d.images),
          walls: withZ('wall', d.walls),
          conduits: withZ('conduit', d.conduits),
          symbols: withZ('symbol', d.symbols),
          texts: withZ('text', d.texts),
          dimensions: withZ('dimension', d.dimensions || []),
        };
      });
    },
    [selectedItems, commit]
  );

  const startImageCalibration = useCallback(
    (imageId: string) => {
      setTool('select');
      setCalibration({ imageId, p1: null, p2: null });
      showToast('Clique em 2 pontos de uma medida conhecida na imagem');
    },
    [showToast]
  );

  const cancelImageCalibration = useCallback(() => {
    setCalibration(null);
  }, []);

  const applyImageCalibration = useCallback(
    (realMeters: number) => {
      if (!calibration || !calibration.p1 || !calibration.p2) return;
      const targetImage = doc.images.find((img) => img.id === calibration.imageId);
      if (!targetImage) {
        setCalibration(null);
        return;
      }
      const patch = calibrateReferenceImageScale(
        targetImage,
        calibration.p1,
        calibration.p2,
        realMeters
      );
      if (!patch) return;

      commit((d) => ({
        ...d,
        images: d.images.map((img) =>
          img.id === calibration.imageId ? { ...img, ...patch } : img
        ),
      }));
      setCalibration(null);
      showToast('Escala da imagem calibrada');
    },
    [calibration, doc.images, commit, showToast]
  );

  const handleEscape = useCallback(() => {
    if (interactRef.current.isDrawing) {
      interactRef.current.isDrawing = false;
      interactRef.current.drawStart = null;
      interactRef.current.snapTarget = null;
      draw();
      return;
    }
    if (calibration) {
      setCalibration(null);
      return;
    }
    if (exportOpen || projectsOpen || settingsOpen || aboutOpen || contextMenu) {
      setExportOpen(false);
      setProjectsOpen(false);
      setSettingsOpen(false);
      setAboutOpen(false);
      setContextMenu(null);
      return;
    }
    if (highlightedCircuit) {
      setHighlightedCircuit(null);
      return;
    }
    setSelectedItems([]);
  }, [calibration, draw, exportOpen, projectsOpen, settingsOpen, aboutOpen, contextMenu, highlightedCircuit]);

  const handleTriggerImage = useCallback(() => {
    imageInputRef.current?.click();
  }, []);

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
    onTriggerImage: handleTriggerImage,
    onEscape: handleEscape,
  });

  const importDxfFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const walls = parseDxfToWalls(String(ev.target?.result || ''));
          if (walls.length === 0) {
            showToast('Nenhuma linha ou parede 2D encontrada no arquivo DXF');
            return;
          }
          commit((d) => ({ ...d, walls: [...d.walls, ...walls] }));
          setSelectedItems(walls.map((w) => ({ id: w.id, kind: 'wall' as const })));
          pendingFitRef.current = true;
          showToast(
            `${walls.length} ${walls.length === 1 ? 'parede importada' : 'paredes importadas'} do DXF`
          );
        } catch {
          showToast('Falha ao ler o arquivo DXF');
        }
      };
      reader.readAsText(file);
    },
    [commit, showToast]
  );

  const handleImportJson = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (isDxfFile(file)) {
      importDxfFile(file);
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || '')) as {
          state?: Partial<ProjectDocument>;
        } & Partial<ProjectDocument>;
        const data = parsed.state || parsed;
        commit(normalizeProjectDocument(data));
        pendingFitRef.current = true;
        setSelectedItems([]);
        setHighlightedCircuit(null);
        showToast('Projeto JSON carregado');
      } catch {
        showToast('Falha ao ler o arquivo JSON');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const insertReferenceImage = useCallback(
    (
      dataUrl: string,
      naturalWidth: number,
      naturalHeight: number,
      options?: { startCalibration?: boolean; toastMessage?: string }
    ) => {
      const img = new Image();
      img.onload = () => {
        const nw = img.naturalWidth || naturalWidth || 320;
        const nh = img.naturalHeight || naturalHeight || 240;
        const w = Math.min(540, nw);
        const h = w * (nh / Math.max(1, nw));
        const item: ReferenceImageItem = {
          id: uid('img'),
          src: dataUrl,
          x: 100,
          y: 80,
          width: w,
          height: h,
          opacity: 0.65,
          locked: false,
          zIndex: 0,
        };
        imageCacheRef.current[item.id] = img;
        commit((d) => ({ ...d, images: [...d.images, item] }));
        setSelectedItems([{ id: item.id, kind: 'image' }]);
        if (options?.startCalibration) {
          setCalibration({ imageId: item.id, p1: null, p2: null });
          setTool('select');
          showToast(
            options.toastMessage || 'Planta inserida — clique em 2 pontos para calibrar a escala'
          );
        } else {
          showToast(options?.toastMessage || 'Imagem de referência inserida');
        }
      };
      img.src = dataUrl;
    },
    [commit, showToast]
  );

  const closePendingPdf = useCallback(() => {
    setPendingPdf((prev) => {
      if (prev) void prev.destroy();
      return null;
    });
  }, []);

  const handleImageFile = (file: File) => {
    if (isDxfFile(file)) {
      importDxfFile(file);
      return;
    }
    if (isPdfFile(file)) {
      showToast('Carregando planta PDF...');
      void loadPdfDocument(file)
        .then(async (handle) => {
          if (handle.numPages <= 1) {
            const page = await handle.renderPageToDataUrl(1, { maxDimensionPx: 1800 });
            await handle.destroy();
            insertReferenceImage(page.dataUrl, page.width, page.height, {
              startCalibration: true,
              toastMessage: 'Planta PDF inserida — clique em 2 pontos para calibrar a escala',
            });
          } else {
            setPendingPdf((prev) => {
              if (prev) void prev.destroy();
              return handle;
            });
          }
        })
        .catch(() => {
          showToast('Falha ao ler o arquivo PDF');
        });
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = String(ev.target?.result || '');
      insertReferenceImage(dataUrl, 480, 360);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="bg-slate-50 text-slate-800 dark:bg-slate-950 dark:text-slate-100 flex flex-col h-screen overflow-hidden">
      <Header
        tool={tool}
        setTool={setTool}
        onToggleLeft={() =>
          window.innerWidth < 1024 ? setLeftOpenMobile((v) => !v) : setLeftHiddenDesktop((v) => !v)
        }
        onToggleRight={() =>
          window.innerWidth < 1024 ? setRightOpenMobile((v) => !v) : setRightHiddenDesktop((v) => !v)
        }
        onOpenProjects={() => setProjectsOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onTriggerImage={handleTriggerImage}
        onImportJson={handleImportJson}
      />

      <div className="flex-1 flex overflow-hidden relative">
        {(leftOpenMobile || rightOpenMobile) && (
          <div
            onClick={() => {
              setLeftOpenMobile(false);
              setRightOpenMobile(false);
            }}
            className="absolute inset-0 bg-slate-950/40 z-20 lg:hidden"
          />
        )}

        <LeftSidebar
          openMobile={leftOpenMobile}
          hiddenDesktop={leftHiddenDesktop}
          onCloseMobile={() => setLeftOpenMobile(false)}
          onAddSymbol={(type) => {
            const c = canvasRef.current;
            const mid = c ? screenToWorld(c.clientWidth / 2, c.clientHeight / 2) : { x: 300, y: 200 };
            addSymbolAt(type, mid.x, mid.y);
          }}
          onClear={() => {
            commit({ ...EMPTY_PROJECT_STATE });
            setSelectedItems([]);
            setHighlightedCircuit(null);
            imageCacheRef.current = {};
            showToast('Área de desenho limpa');
          }}
          onLoadExample={() => {
            commit(createDefaultExampleProject());
            pendingFitRef.current = true;
            setSelectedItems([]);
            setHighlightedCircuit(null);
            showToast('Planta de exemplo carregada');
          }}
        />

        <EditorCanvas
          canvasRef={canvasRef}
          viewRef={viewRef}
          interactRef={interactRef}
          tool={tool}
          setTool={setTool}
          selectedItems={selectedItems}
          setSelectedItems={setSelectedItems}
          zoomInput={zoomInput}
          setZoomInput={setZoomInput}
          setZoomLevel={setZoomLevel}
          fitToScreen={fitToScreen}
          screenToWorld={screenToWorld}
          addSymbolAt={addSymbolAt}
          handleImageFile={handleImageFile}
          onOpenContextMenu={setContextMenu}
          onCloseContextMenu={() => setContextMenu(null)}
          draw={draw}
          leftHiddenDesktop={leftHiddenDesktop}
          rightHiddenDesktop={rightHiddenDesktop}
          calibration={calibration}
          onUpdateCalibration={setCalibration}
          onApplyCalibration={applyImageCalibration}
          highlightedCircuit={highlightedCircuit}
          onClearHighlightedCircuit={() => setHighlightedCircuit(null)}
          onFloorChanged={() => {
            pendingFitRef.current = true;
            setSelectedItems([]);
            setHighlightedCircuit(null);
            setCalibration(null);
          }}
          showToast={showToast}
        />

        <RightSidebar
          openMobile={rightOpenMobile}
          hiddenDesktop={rightHiddenDesktop}
          onCloseMobile={() => setRightOpenMobile(false)}
          selectedItems={selectedItems}
          setSelectedItems={setSelectedItems}
          highlightedCircuit={highlightedCircuit}
          onToggleHighlightCircuit={setHighlightedCircuit}
          onDeleteSelected={deleteSelected}
          onFlipSelected={flipSelected}
          onAlignSelected={alignSelected}
          onGroup={groupSelected}
          onUngroup={ungroupSelected}
          onToggleLockSelected={toggleLockSelected}
          onUnlockAll={unlockAllElements}
          onChangeLayer={changeSelectedLayer}
          calibratingImageId={calibration?.imageId ?? null}
          onStartImageCalibration={startImageCalibration}
          onCancelImageCalibration={cancelImageCalibration}
          onOpenSingleLine={() => setSingleLineOpen(true)}
          onOpenBudget={() => setBudgetOpen(true)}
          onOpenAbout={() => setAboutOpen(true)}
          showToast={showToast}
        />
      </div>

      <input
        ref={imageInputRef}
        type="file"
        accept="image/*,.pdf,.dxf,application/pdf"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleImageFile(file);
          e.target.value = '';
        }}
        className="hidden"
      />

      <CanvasContextMenu
        position={contextMenu}
        hasSelection={selectedItems.length > 0}
        hasSelectedSymbols={selectedItems.some((i) => i.kind === 'symbol')}
        canPaste={hasClipboard}
        canGroup={selectedItems.length >= 2}
        canUngroup={doc.groups.some((g) =>
          g.members.some((m) => selectedItems.some((s) => s.id === m.id && s.kind === m.kind))
        )}
        allSelectedLocked={
          selectedItems.length > 0 && selectedItems.every((ref) => isElementLocked(doc, ref))
        }
        onClose={() => setContextMenu(null)}
        onCopy={copySelected}
        onPaste={pasteClipboard}
        onDuplicate={duplicateSelected}
        onRotate={rotateSelected}
        onFlip={flipSelected}
        onGroup={groupSelected}
        onUngroup={ungroupSelected}
        onToggleLock={toggleLockSelected}
        onChangeLayer={changeSelectedLayer}
        onFitToScreen={fitToScreen}
        onDelete={deleteSelected}
      />

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        includeBomPng={includeBomPng}
        setIncludeBomPng={setIncludeBomPng}
        bomByRoomPng={bomByRoomPng}
        setBomByRoomPng={setBomByRoomPng}
        includeLegendPng={includeLegendPng}
        setIncludeLegendPng={setIncludeLegendPng}
        includeTitleBlockPng={includeTitleBlockPng}
        setIncludeTitleBlockPng={setIncludeTitleBlockPng}
        titleBlock={{ ...DEFAULT_TITLE_BLOCK, ...(doc.titleBlock || {}) }}
        floorCount={getProjectFloors(doc).length}
        onChangeTitleBlock={(patch) =>
          commit((d) => ({
            ...d,
            titleBlock: { ...DEFAULT_TITLE_BLOCK, ...(d.titleBlock || {}), ...patch },
          }))
        }
        onExportPdf={(pdfOptions) => {
          const { pageCount } = exportProjectPdf(doc, pdfOptions, imageCacheRef.current);
          setExportOpen(false);
          showToast(
            pageCount > 1
              ? `PDF técnico exportado (${pdfOptions.paperSize}, ${pageCount} pavimentos)`
              : `PDF técnico exportado (${pdfOptions.paperSize})`
          );
        }}
        onExportPng={() => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          exportCanvasPng(
            canvas,
            () => {
              setExportOpen(false);
              const extras = [
                includeLegendPng ? 'legenda' : null,
                includeBomPng ? 'lista de materiais' : null,
                includeTitleBlockPng ? 'carimbo técnico' : null,
              ].filter(Boolean);
              showToast(
                extras.length > 0
                  ? `Imagem PNG exportada com ${extras.join(', ')}`
                  : 'Imagem PNG exportada'
              );
            },
            {
              doc,
              includeBom: includeBomPng,
              bomByRoom: bomByRoomPng,
              includeLegend: includeLegendPng,
              includeTitleBlock: includeTitleBlockPng,
              isDark,
            }
          );
        }}
        onExportSvg={() => {
          const canvas = canvasRef.current;
          exportProjectSvg(
            doc,
            viewRef.current,
            canvas?.clientWidth || 1000,
            canvas?.clientHeight || 700
          );
          setExportOpen(false);
          showToast('Arquivo SVG exportado');
        }}
        onExportDxf={() => {
          exportProjectDxf(doc);
          setExportOpen(false);
          showToast('Arquivo DXF exportado em metros por camadas');
        }}
        onExportCsv={() => {
          exportProjectCsv(doc);
          setExportOpen(false);
          showToast('Planilha CSV exportada');
        }}
        onExportJson={() => {
          exportProjectJson(doc);
          setExportOpen(false);
          showToast('Projeto JSON salvo');
        }}
      />

      <ProjectsModal
        open={projectsOpen}
        onClose={() => setProjectsOpen(false)}
        onProjectActivated={() => {
          pendingFitRef.current = true;
          setSelectedItems([]);
          setHighlightedCircuit(null);
          setCalibration(null);
          imageCacheRef.current = {};
        }}
        showToast={showToast}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        isDark={isDark}
        onToggleTheme={() => setIsDark((v) => !v)}
      />

      <PdfImportModal
        pdfHandle={pendingPdf}
        onClose={closePendingPdf}
        onConfirmPage={(rendered, opts) => {
          closePendingPdf();
          insertReferenceImage(rendered.dataUrl, rendered.width, rendered.height, {
            startCalibration: opts.startCalibration,
            toastMessage: opts.startCalibration
              ? `Página ${opts.pageNumber} do PDF inserida — clique em 2 pontos para calibrar`
              : `Página ${opts.pageNumber} do PDF inserida`,
          });
        }}
      />

      <SingleLineModal
        open={singleLineOpen}
        onClose={() => setSingleLineOpen(false)}
        showToast={showToast}
      />

      <BudgetModal
        open={budgetOpen}
        onClose={() => setBudgetOpen(false)}
        showToast={showToast}
      />

      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />

      <Toast message={toastMessage} />
    </div>
  );
}

export default function App() {
  return (
    <ProjectProvider>
      <EditorWorkspace />
    </ProjectProvider>
  );
}
