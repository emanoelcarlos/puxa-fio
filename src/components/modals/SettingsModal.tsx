import { useEffect, useState } from 'react';
import {
  DEFAULT_CABLE_MARGIN_PERCENT,
  DEFAULT_CEILING_HEIGHT_METERS,
  DEFAULT_LAYER_VISIBILITY,
} from '../../constants/editor';
import { useProject } from '../../context/ProjectContext';
import type { LayerVisibility } from '../../types/project';
import { Modal } from '../common/Modal';

const LAYER_TOGGLES: Array<[keyof LayerVisibility, string]> = [
  ['architecture', 'Arquitetura'],
  ['lighting', 'Iluminação'],
  ['outlets', 'Tomadas / Quadros'],
  ['conduits', 'Eletrodutos'],
  ['rooms', 'Cômodos'],
  ['dimensions', 'Cotas'],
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
  const ceilingHeight = doc.ceilingHeightMeters ?? DEFAULT_CEILING_HEIGHT_METERS;
  const [ceilingDraft, setCeilingDraft] = useState(ceilingHeight.toFixed(2));

  useEffect(() => {
    setCeilingDraft((prev) => (Number(prev) === ceilingHeight ? prev : ceilingHeight.toFixed(2)));
  }, [ceilingHeight, open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Configurações do Editor"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold transition"
        >
          Concluir
        </button>
      }
    >
      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {/* Theme segmented toggle */}
        <div className="pb-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Tema da Interface
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Aparência do editor e da planta
            </div>
          </div>
          <div
            role="group"
            aria-label="Tema da Interface"
            className="grid grid-cols-2 gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0"
          >
            <button
              type="button"
              aria-pressed={!isDark}
              onClick={() => isDark && onToggleTheme()}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                !isDark
                  ? 'bg-white dark:bg-slate-900 text-[#C2410C] shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Claro
            </button>
            <button
              type="button"
              aria-pressed={isDark}
              onClick={() => !isDark && onToggleTheme()}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                isDark
                  ? 'bg-slate-900 text-[#FB923C] shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Escuro
            </button>
          </div>
        </div>

        {/* Drawing & electrical defaults */}
        <div className="py-4 space-y-3.5">
          <div className="grid grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Tensão Padrão
              </span>
              <select
                aria-label="Tensão Padrão"
                value={String(doc.defaultVoltage ?? 127)}
                onChange={(e) =>
                  commit((d) => ({
                    ...d,
                    defaultVoltage: Number(e.target.value) === 220 ? 220 : 127,
                  }))
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C]"
              >
                <option value="127">127 V</option>
                <option value="220">220 V</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Passo da Grade
              </span>
              <select
                value={Number(doc.gridStepMeters).toFixed(2)}
                onChange={(e) => commit((d) => ({ ...d, gridStepMeters: Number(e.target.value) }))}
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C]"
              >
                <option value="0.10">0,10 m</option>
                <option value="0.25">0,25 m</option>
                <option value="0.50">0,50 m</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Símbolos
              </span>
              <select
                value={Number(doc.globalSymbolScale).toFixed(2)}
                onChange={(e) =>
                  commit((d) => ({ ...d, globalSymbolScale: Number(e.target.value) }))
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C]"
              >
                <option value="0.55">55%</option>
                <option value="0.70">70%</option>
                <option value="0.85">85%</option>
                <option value="1.00">100%</option>
                <option value="1.20">120%</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Pé-direito (m)
              </span>
              <input
                aria-label="Pé-direito (m)"
                type="number"
                min="2"
                max="6"
                step="0.1"
                value={ceilingDraft}
                onChange={(e) => {
                  const raw = e.target.value;
                  setCeilingDraft(raw);
                  const val = Number(raw);
                  if (raw.trim() !== '' && Number.isFinite(val) && val >= 2 && val <= 6) {
                    commit((d) => ({ ...d, ceilingHeightMeters: Math.round(val * 100) / 100 }));
                  }
                }}
                onBlur={() => {
                  const val = Number(ceilingDraft);
                  if (!Number.isFinite(val) || val < 2 || val > 6) {
                    setCeilingDraft(ceilingHeight.toFixed(2));
                  } else {
                    const rounded = Math.round(val * 100) / 100;
                    setCeilingDraft(rounded.toFixed(2));
                    if (rounded !== ceilingHeight) {
                      commit((d) => ({ ...d, ceilingHeightMeters: rounded }));
                    }
                  }
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Margem Técnica (%)
              </span>
              <select
                aria-label="Margem Técnica (%)"
                value={String(doc.cableMarginPercent ?? DEFAULT_CABLE_MARGIN_PERCENT)}
                onChange={(e) =>
                  commit((d) => ({ ...d, cableMarginPercent: Number(e.target.value) }))
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C]"
              >
                <option value="0">0% (exato)</option>
                <option value="5">+5%</option>
                <option value="10">+10% (padrão)</option>
                <option value="15">+15%</option>
                <option value="20">+20%</option>
              </select>
            </label>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-slate-700 dark:text-slate-200">Sensibilidade do Zoom</span>
              <span className="font-mono tabular-nums text-[#C2410C] dark:text-[#FB923C]">
                {Math.round((doc.scrollSensitivity ?? 0.35) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="5"
              max="150"
              step="5"
              value={Math.round((doc.scrollSensitivity ?? 0.35) * 100)}
              onChange={(e) =>
                commit((d) => ({ ...d, scrollSensitivity: Number(e.target.value) / 100 }))
              }
              className="w-full accent-[#EA580C]"
            />
          </div>
        </div>

        {/* Layer visibility */}
        <div className="pt-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Camadas Visíveis
            </span>
            {Object.values(doc.layerVisibility || DEFAULT_LAYER_VISIBILITY).some((v) => !v) && (
              <button
                type="button"
                onClick={() =>
                  commit((d) => ({ ...d, layerVisibility: { ...DEFAULT_LAYER_VISIBILITY } }))
                }
                className="text-[11px] font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline"
              >
                Mostrar todas
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1">
            {LAYER_TOGGLES.map(([key, label]) => {
              const checked = (doc.layerVisibility ?? DEFAULT_LAYER_VISIBILITY)[key] !== false;
              return (
                <label
                  key={key}
                  className="flex items-center gap-2 py-1 px-1.5 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none transition"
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
