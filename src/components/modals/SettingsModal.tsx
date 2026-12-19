import { DEFAULT_LAYER_VISIBILITY } from '../../constants/editor';
import { useProject } from '../../context/ProjectContext';
import type { LayerVisibility } from '../../types/project';
import { Modal } from '../common/Modal';

const LAYER_TOGGLES: Array<[keyof LayerVisibility, string]> = [
  ['architecture', 'Arquitetura'],
  ['lighting', 'Iluminação'],
  ['outlets', 'Tomadas / Quadros'],
  ['conduits', 'Eletrodutos'],
  ['rooms', 'Cômodos'],
  ['images', 'Imagem de Ref.'],
];

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

export function SettingsModal({ open, onClose, isDark, onToggleTheme }: SettingsModalProps) {
  const { doc, commit } = useProject();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Configurações do Editor"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold transition"
        >
          Concluir
        </button>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold">Tema da Interface</div>
            <div className="text-[11px] text-slate-500">Alternar entre modo claro e escuro</div>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            {isDark ? 'Modo Escuro' : 'Modo Claro'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="text-xs font-semibold">Tensão Padrão</span>
            <select
              aria-label="Tensão Padrão"
              value={String(doc.defaultVoltage ?? 127)}
              onChange={(e) =>
                commit((d) => ({ ...d, defaultVoltage: Number(e.target.value) === 220 ? 220 : 127 }))
              }
              className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <option value="127">127 V</option>
              <option value="220">220 V</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Passo da Grade</span>
            <select
              value={Number(doc.gridStepMeters).toFixed(2)}
              onChange={(e) => commit((d) => ({ ...d, gridStepMeters: Number(e.target.value) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <option value="0.10">0,10 m</option>
              <option value="0.25">0,25 m</option>
              <option value="0.50">0,50 m</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Símbolos</span>
            <select
              value={Number(doc.globalSymbolScale).toFixed(2)}
              onChange={(e) => commit((d) => ({ ...d, globalSymbolScale: Number(e.target.value) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <option value="0.55">55%</option>
              <option value="0.70">70%</option>
              <option value="0.85">85%</option>
              <option value="1.00">100%</option>
              <option value="1.20">120%</option>
            </select>
          </label>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-semibold">
            <span>Sensibilidade do Zoom</span>
            <span className="font-mono text-[#C2410C] dark:text-[#FB923C]">
              {Math.round((doc.scrollSensitivity ?? 0.35) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min="5"
            max="150"
            step="5"
            value={Math.round((doc.scrollSensitivity ?? 0.35) * 100)}
            onChange={(e) => commit((d) => ({ ...d, scrollSensitivity: Number(e.target.value) / 100 }))}
            className="w-full accent-[#EA580C]"
          />
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Camadas Visíveis</span>
            {Object.values(doc.layerVisibility || DEFAULT_LAYER_VISIBILITY).some((v) => !v) && (
              <button
                type="button"
                onClick={() =>
                  commit((d) => ({ ...d, layerVisibility: { ...DEFAULT_LAYER_VISIBILITY } }))
                }
                className="text-[11px] font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline cursor-pointer"
              >
                Mostrar todas
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {LAYER_TOGGLES.map(([key, label]) => {
              const checked = (doc.layerVisibility ?? DEFAULT_LAYER_VISIBILITY)[key] !== false;
              return (
                <label
                  key={key}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-xs cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      commit((d) => ({
                        ...d,
                        layerVisibility: {
                          ...DEFAULT_LAYER_VISIBILITY,
                          ...(d.layerVisibility || {}),
                          [key]: e.target.checked,
                        },
                      }))
                    }
                    className="rounded accent-[#EA580C]"
                  />
                  <span>{label}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}
