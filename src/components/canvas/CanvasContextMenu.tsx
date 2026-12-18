import type { ContextMenuPosition, FlipAxis, LayerDirection } from '../../types/editor';

interface CanvasContextMenuProps {
  position: ContextMenuPosition | null;
  hasSelection: boolean;
  hasSelectedSymbols: boolean;
  canGroup: boolean;
  canUngroup: boolean;
  onClose: () => void;
  onRotate: (deg: number) => void;
  onFlip: (axis: FlipAxis) => void;
  onGroup: () => void;
  onUngroup: () => void;
  onChangeLayer: (dir: LayerDirection) => void;
  onFitToScreen: () => void;
  onDelete: () => void;
}

export function CanvasContextMenu({
  position,
  hasSelection,
  hasSelectedSymbols,
  canGroup,
  canUngroup,
  onClose,
  onRotate,
  onFlip,
  onGroup,
  onUngroup,
  onChangeLayer,
  onFitToScreen,
  onDelete,
}: CanvasContextMenuProps) {
  if (!position) return null;

  const run = (fn: () => void) => {
    fn();
    onClose();
  };

  const itemClass =
    'w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent transition';

  return (
    <div
      style={{ left: position.x, top: position.y }}
      className="fixed z-50 min-w-[205px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1.5 text-xs"
    >
      <button
        type="button"
        disabled={!hasSelectedSymbols}
        onClick={() => run(() => onRotate(45))}
        className={`${itemClass} flex justify-between`}
      >
        <span>Rotacionar 45°</span>
        <span className="font-mono text-slate-400">R</span>
      </button>
      <button
        type="button"
        disabled={!hasSelectedSymbols}
        onClick={() => run(() => onFlip('horizontal'))}
        className={`${itemClass} flex justify-between`}
      >
        <span>Espelhar Horizontal</span>
        <span className="font-mono text-slate-400">H</span>
      </button>
      <button
        type="button"
        disabled={!hasSelectedSymbols}
        onClick={() => run(() => onFlip('vertical'))}
        className={`${itemClass} flex justify-between`}
      >
        <span>Espelhar Vertical</span>
        <span className="font-mono text-slate-400">Y</span>
      </button>

      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

      <button
        type="button"
        disabled={!canGroup}
        onClick={() => run(onGroup)}
        className={itemClass}
      >
        Agrupar Seleção
      </button>
      <button
        type="button"
        disabled={!canUngroup}
        onClick={() => run(onUngroup)}
        className={itemClass}
      >
        Desagrupar
      </button>
      <button
        type="button"
        disabled={!hasSelection}
        onClick={() => run(() => onChangeLayer('top'))}
        className={itemClass}
      >
        Trazer para Frente
      </button>
      <button
        type="button"
        disabled={!hasSelection}
        onClick={() => run(() => onChangeLayer('bottom'))}
        className={itemClass}
      >
        Enviar para Trás
      </button>

      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

      <button
        type="button"
        onClick={() => run(onFitToScreen)}
        className={itemClass}
      >
        Centralizar Planta
      </button>
      <button
        type="button"
        disabled={!hasSelection}
        onClick={() => run(onDelete)}
        className="w-full px-3 py-1.5 text-left text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent transition"
      >
        Excluir Selecionados
      </button>
    </div>
  );
}
