import { useEffect, useRef } from 'react';
import type { ContextMenuPosition, FlipAxis, LayerDirection } from '../../types/editor';

interface CanvasContextMenuProps {
  position: ContextMenuPosition | null;
  hasSelection: boolean;
  hasSelectedSymbols: boolean;
  canPaste: boolean;
  canGroup: boolean;
  canUngroup: boolean;
  allSelectedLocked?: boolean;
  onClose: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onRotate: (deg: number) => void;
  onFlip: (axis: FlipAxis) => void;
  onGroup: () => void;
  onUngroup: () => void;
  onToggleLock?: () => void;
  onChangeLayer: (dir: LayerDirection) => void;
  onFitToScreen: () => void;
  onDelete: () => void;
}

export function CanvasContextMenu({
  position,
  hasSelection,
  hasSelectedSymbols,
  canPaste,
  canGroup,
  canUngroup,
  allSelectedLocked = false,
  onClose,
  onCopy,
  onPaste,
  onDuplicate,
  onRotate,
  onFlip,
  onGroup,
  onUngroup,
  onToggleLock,
  onChangeLayer,
  onFitToScreen,
  onDelete,
}: CanvasContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!position) return;

    const handleOutsidePointerDown = (e: Event) => {
      const target = e.target as Node | null;
      if (menuRef.current && target && menuRef.current.contains(target)) return;
      onClose();
    };

    const handleWindowBlur = () => onClose();

    window.addEventListener('pointerdown', handleOutsidePointerDown, true);
    window.addEventListener('mousedown', handleOutsidePointerDown, true);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointerDown, true);
      window.removeEventListener('mousedown', handleOutsidePointerDown, true);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [position, onClose]);

  if (!position) return null;

  const run = (fn: () => void) => {
    fn();
    onClose();
  };

  const itemClass =
    'flex items-center justify-between w-full px-3 py-1.5 text-left cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent transition';

  return (
    <div
      ref={menuRef}
      style={{ left: position.x, top: position.y }}
      className="fixed z-50 w-48 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1.5 text-xs"
    >
      <button
        type="button"
        disabled={!hasSelection}
        onClick={() => run(onCopy)}
        className={itemClass}
      >
        <span>Copiar</span>
        <span className="font-mono text-slate-400">Ctrl+C</span>
      </button>
      <button
        type="button"
        disabled={!canPaste}
        onClick={() => run(onPaste)}
        className={itemClass}
      >
        <span>Colar</span>
        <span className="font-mono text-slate-400">Ctrl+V</span>
      </button>
      <button
        type="button"
        disabled={!hasSelection}
        onClick={() => run(onDuplicate)}
        className={itemClass}
      >
        <span>Duplicar</span>
        <span className="font-mono text-slate-400">Ctrl+D</span>
      </button>

      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

      <button
        type="button"
        disabled={!hasSelectedSymbols}
        onClick={() => run(() => onRotate(45))}
        className={itemClass}
      >
        <span>Girar 45°</span>
        <span className="font-mono text-slate-400">G</span>
      </button>
      <button
        type="button"
        disabled={!hasSelectedSymbols}
        onClick={() => run(() => onFlip('horizontal'))}
        className={itemClass}
      >
        <span>Espelhar Horizontal</span>
        <span className="font-mono text-slate-400">H</span>
      </button>
      <button
        type="button"
        disabled={!hasSelectedSymbols}
        onClick={() => run(() => onFlip('vertical'))}
        className={itemClass}
      >
        <span>Espelhar Vertical</span>
        <span className="font-mono text-slate-400">V</span>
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
      {onToggleLock && (
        <button
          type="button"
          disabled={!hasSelection}
          onClick={() => run(onToggleLock)}
          className={itemClass}
        >
          <span>{allSelectedLocked ? 'Desbloquear' : 'Bloquear'}</span>
          <span className="font-mono text-slate-400">Ctrl+L</span>
        </button>
      )}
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
        className="flex items-center justify-between w-full px-3 py-1.5 text-left cursor-pointer text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent transition"
      >
        Excluir Selecionados
      </button>
    </div>
  );
}
