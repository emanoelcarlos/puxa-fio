import { useMemo, useState } from 'react';
import { useProject } from '../../context/ProjectContext';
import { getActiveFloorId, getProjectFloors } from '../../utils/floors';
import type { ScheduleScope } from '../../utils/schedule';
import {
  buildSingleLineModel,
  buildSingleLineSvgMarkup,
  exportSingleLinePdf,
  exportSingleLinePng,
  exportSingleLineSvg,
} from '../../utils/singleLine';
import { Modal } from '../common/Modal';

interface SingleLineModalProps {
  open: boolean;
  onClose: () => void;
  showToast: (msg: string) => void;
}

export function SingleLineModal({ open, onClose, showToast }: SingleLineModalProps) {
  const { doc } = useProject();
  const [scope, setScope] = useState<ScheduleScope>('all');

  const floors = useMemo(() => getProjectFloors(doc), [doc]);
  const activeFloorId = getActiveFloorId(doc);
  const activeFloorName = floors.find((f) => f.id === activeFloorId)?.name || 'Térreo';
  const effectiveScope: ScheduleScope = floors.length > 1 ? scope : 'active';

  const model = useMemo(
    () => buildSingleLineModel(doc, effectiveScope),
    [doc, effectiveScope]
  );
  const svgMarkup = useMemo(
    () => buildSingleLineSvgMarkup(doc, effectiveScope),
    [doc, effectiveScope]
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Diagrama Unifilar & Quadro de Cargas (QDC)"
      maxWidthClass="max-w-4xl"
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            Geral {model.mainBreakerPoles}P {model.mainBreakerAmps}A | Ramal {model.feederGauge} |{' '}
            {model.allCircuits.length} circuito(s)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                exportSingleLineSvg(doc, effectiveScope);
                showToast('Diagrama Unifilar exportado em SVG');
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#EA580C] text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
            >
              Exportar SVG
            </button>
            <button
              type="button"
              onClick={() => {
                void exportSingleLinePng(doc, effectiveScope).then(() =>
                  showToast('Diagrama Unifilar exportado em PNG')
                );
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#EA580C] text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
            >
              Exportar PNG
            </button>
            <button
              type="button"
              onClick={() => {
                void exportSingleLinePdf(doc, effectiveScope).then(() =>
                  showToast('Diagrama Unifilar exportado em PDF')
                );
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold transition"
            >
              Exportar PDF
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {floors.length > 1 && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">Escopo do QDC:</span>
            <div
              role="group"
              aria-label="Escopo do diagrama unifilar"
              className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <button
                type="button"
                onClick={() => setScope('active')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                  effectiveScope === 'active'
                    ? 'bg-white dark:bg-slate-900 text-[#C2410C] dark:text-[#FB923C] shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {activeFloorName}
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                  effectiveScope === 'all'
                    ? 'bg-white dark:bg-slate-900 text-[#C2410C] dark:text-[#FB923C] shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Imóvel inteiro ({floors.length} pav.)
              </button>
            </div>
          </div>
        )}

        {/* Crisp white drafting sheet for the vector Single-Line Diagram */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white overflow-auto max-h-[380px] p-2">
          <div
            aria-label="Visualização do Diagrama Unifilar"
            className="min-w-[640px]"
            dangerouslySetInnerHTML={{ __html: svgMarkup }}
          />
        </div>

        {/* Complete Panel Load Schedule Table */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-1.5 px-2.5">Circ.</th>
                <th className="py-1.5 px-2">Descrição</th>
                <th className="py-1.5 px-2 text-center">Fase</th>
                <th className="py-1.5 px-2 text-center">Tensão</th>
                <th className="py-1.5 px-2 text-right">VA / W</th>
                <th className="py-1.5 px-2 text-right">I (A)</th>
                <th className="py-1.5 px-2 text-right">Disjuntor</th>
                <th className="py-1.5 px-2 text-right">Cabo</th>
                <th className="py-1.5 px-2.5 text-center">DR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 font-mono tabular-nums">
              {model.allCircuits.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-4 text-center font-sans text-slate-500">
                    Nenhum circuito definido na planta.
                  </td>
                </tr>
              ) : (
                model.allCircuits.map((c) => (
                  <tr key={c.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-1.5 px-2.5 font-bold text-[#C2410C] dark:text-[#FB923C]">
                      {c.key}
                    </td>
                    <td className="py-1.5 px-2 font-sans text-slate-700 dark:text-slate-200">
                      {c.description}
                    </td>
                    <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300">
                      {c.phase}
                    </td>
                    <td className="py-1.5 px-2 text-center text-slate-600 dark:text-slate-300">
                      {c.voltage}V
                    </td>
                    <td className="py-1.5 px-2 text-right text-slate-800 dark:text-slate-200">
                      {c.va} VA / {c.watts} W
                    </td>
                    <td className="py-1.5 px-2 text-right text-slate-800 dark:text-slate-200">
                      {c.currentAmps.toFixed(1)}
                    </td>
                    <td className="py-1.5 px-2 text-right text-slate-800 dark:text-slate-200">
                      {c.poles}P {c.curve}
                      {c.breakerAmps}A
                    </td>
                    <td className="py-1.5 px-2 text-right text-slate-700 dark:text-slate-300">
                      {c.gauge}
                    </td>
                    <td className="py-1.5 px-2.5 text-center font-sans">
                      {c.drProtected ? (
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Sim
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}
