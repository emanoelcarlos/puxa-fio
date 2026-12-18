import type { ContextMenuPosition, FlipAxis, LayerDirection } from '../../types/editor';

interface CanvasContextMenuProps {
  position: ContextMenuPosition | null;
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

  return (
    <div
      style={{ left: position.x, top: position.y }}
      className="fixed z-50 min-w-[195px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1.5 text-xs"
    >
      <button
        type="button"
        onClick={() => run(() => onRotate(45))}
        className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex justify-between"
      >
        <span>Rotate 45°</span>
        <span className="font-mono text-slate-400">R</span>
      </button>
      <button
        type="button"
        onClick={() => run(() => onFlip('horizontal'))}
        className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex justify-between"
      >
        <span>Flip Horizontal</span>
        <span className="font-mono text-slate-400">H</span>
      </button>
      <button
        type="button"
        onClick={() => run(() => onFlip('vertical'))}
        className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex justify-between"
      >
        <span>Flip Vertical</span>
        <span className="font-mono text-slate-400">Y</span>
      </button>

      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

      <button
        type="button"
        onClick={() => run(onGroup)}
        className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        Group Selection
      </button>
      <button
        type="button"
        onClick={() => run(onUngroup)}
        className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        Ungroup
      </button>
      <button
        type="button"
        onClick={() => run(() => onChangeLayer('top'))}
        className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        Bring to Front
      </button>
      <button
        type="button"
        onClick={() => run(() => onChangeLayer('bottom'))}
        className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        Send to Back
      </button>

      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

      <button
        type="button"
        onClick={() => run(onFitToScreen)}
        className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        Fit Plan to Screen
      </button>
      <button
        type="button"
        onClick={() => run(onDelete)}
        className="w-full px-3 py-1.5 text-left text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
      >
        Delete Selected
      </button>
    </div>
  );
}
