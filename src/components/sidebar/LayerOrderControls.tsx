import type { LayerDirection } from '../../types/editor';

interface LayerOrderControlsProps {
  onChangeLayer: (direction: LayerDirection) => void;
}

const LAYER_OPTIONS: Array<[LayerDirection, string]> = [
  ['bottom', 'Fundo'],
  ['down', 'Descer'],
  ['up', 'Subir'],
  ['top', 'Frente'],
];

export function LayerOrderControls({ onChangeLayer }: LayerOrderControlsProps) {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] text-slate-500 dark:text-slate-400">Ordem das Camadas</p>
      <div className="grid grid-cols-4 gap-1">
        {LAYER_OPTIONS.map(([dir, label]) => (
          <button
            key={dir}
            type="button"
            onClick={() => onChangeLayer(dir)}
            className="py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-medium transition"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
