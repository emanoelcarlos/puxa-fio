import type { ReactNode } from 'react';
import type { LayerDirection } from '../../types/editor';
import {
  LayerBottomIcon,
  LayerDownIcon,
  LayerTopIcon,
  LayerUpIcon,
} from '../common/Icons';

interface LayerOrderControlsProps {
  onChangeLayer: (direction: LayerDirection) => void;
}

const LAYER_OPTIONS: Array<{ dir: LayerDirection; label: string; icon: ReactNode }> = [
  { dir: 'bottom', label: 'Enviar para o fundo', icon: <LayerBottomIcon /> },
  { dir: 'down', label: 'Descer uma camada', icon: <LayerDownIcon /> },
  { dir: 'up', label: 'Subir uma camada', icon: <LayerUpIcon /> },
  { dir: 'top', label: 'Trazer para frente', icon: <LayerTopIcon /> },
];

export function LayerOrderControls({ onChangeLayer }: LayerOrderControlsProps) {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Ordem das Camadas</p>
      <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
        {LAYER_OPTIONS.map(({ dir, label, icon }) => (
          <button
            key={dir}
            type="button"
            title={label}
            aria-label={label}
            onClick={() => onChangeLayer(dir)}
            className="h-7 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-white transition"
          >
            {icon}
          </button>
        ))}
      </div>
    </div>
  );
}
