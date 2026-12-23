import { Fragment, useMemo, useState } from 'react';
import { useProject } from '../../context/ProjectContext';
import {
  COMMERCIAL_CATEGORY_LABELS,
  computeProjectBudget,
  exportBudgetCsv,
  exportBudgetPdf,
  formatBrl,
  type CommercialBomCategory,
} from '../../utils/budget';
import { getActiveFloorId, getProjectFloors } from '../../utils/floors';
import type { ScheduleScope } from '../../utils/schedule';
import { Modal } from '../common/Modal';

interface BudgetModalProps {
  open: boolean;
  onClose: () => void;
  showToast: (msg: string) => void;
}

const CATEGORY_ORDER: CommercialBomCategory[] = [
  'protection',
  'boxes_plates',
  'devices',
  'conduits',
  'cables',
];

export function BudgetModal({ open, onClose, showToast }: BudgetModalProps) {
  const { doc, commit } = useProject();
  const [scope, setScope] = useState<ScheduleScope>('all');

  const floors = useMemo(() => getProjectFloors(doc), [doc]);
  const activeFloorId = getActiveFloorId(doc);
  const activeFloorName = floors.find((f) => f.id === activeFloorId)?.name || 'Térreo';
  const effectiveScope: ScheduleScope = floors.length > 1 ? scope : 'active';

  const budget = useMemo(
    () => computeProjectBudget(doc, effectiveScope),
    [doc, effectiveScope]
  );

  const setItemPrice = (itemKey: string, price: number) => {
    const safe = Number.isFinite(price) && price >= 0 ? Math.round(price * 100) / 100 : 0;
    commit((d) => ({
      ...d,
      unitPricesBrl: {
        ...(d.unitPricesBrl || {}),
        [itemKey]: safe,
      },
    }));
  };

  const applyReferencePrices = () => {
    const nextPrices: Record<string, number> = { ...(doc.unitPricesBrl || {}) };
    for (const item of budget.items) {
      nextPrices[item.key] = item.referenceUnitPriceBrl;
    }
    commit((d) => ({ ...d, unitPricesBrl: nextPrices }));
    showToast('Preços médios de referência aplicados');
  };

  const clearPrices = () => {
    commit((d) => ({ ...d, unitPricesBrl: {} }));
    showToast('Preços unitários zerados');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Lista Comercial & Orçamento Estimado"
      maxWidthClass="max-w-3xl"
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
              Total Estimado
            </div>
            <div className="font-mono text-sm font-bold tabular-nums text-[#C2410C] dark:text-[#FB923C]">
              {formatBrl(budget.totalBrl)}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                exportBudgetCsv(doc, effectiveScope);
                showToast('Orçamento exportado em CSV');
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#EA580C] text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
            >
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={() => {
                exportBudgetPdf(doc, effectiveScope);
                showToast('Orçamento exportado em PDF');
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold transition"
            >
              Exportar PDF
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={applyReferencePrices}
              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#EA580C] text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition"
            >
              Preencher preços de referência
            </button>
            {budget.pricedCount > 0 && (
              <button
                type="button"
                onClick={clearPrices}
                className="px-2 py-1 rounded-md text-[11px] font-medium text-slate-500 hover:text-rose-600 transition"
              >
                Zerar
              </button>
            )}
          </div>

          {floors.length > 1 && (
            <div
              role="group"
              aria-label="Escopo do orçamento"
              className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <button
                type="button"
                onClick={() => setScope('active')}
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition ${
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
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition ${
                  effectiveScope === 'all'
                    ? 'bg-white dark:bg-slate-900 text-[#C2410C] dark:text-[#FB923C] shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Imóvel inteiro ({floors.length} pav.)
              </button>
            </div>
          )}
        </div>

        {budget.items.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Nenhum item elétrico na planta para gerar lista comercial.
          </div>
        ) : (
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto max-h-[420px] overflow-y-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700 z-10">
                <tr>
                  <th className="py-2 px-3">Material</th>
                  <th className="py-2 px-2 text-right">Qtd.</th>
                  <th className="py-2 px-2 text-right">Preço Unit. (R$)</th>
                  <th className="py-2 px-3 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {CATEGORY_ORDER.map((category) => {
                  const groupItems = budget.items.filter((i) => i.category === category);
                  if (groupItems.length === 0) return null;
                  return (
                    <Fragment key={category}>
                      <tr className="bg-slate-50/80 dark:bg-slate-800/40">
                        <td
                          colSpan={4}
                          className="py-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                        >
                          {COMMERCIAL_CATEGORY_LABELS[category]}
                        </td>
                      </tr>
                      {groupItems.map((item) => (
                        <tr
                          key={item.key}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                        >
                          <td className="py-1.5 px-3 text-slate-700 dark:text-slate-200">
                            {item.name}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {item.quantity} {item.unit}
                          </td>
                          <td className="py-1.5 px-2 text-right">
                            <input
                              type="number"
                              min="0"
                              step="0.5"
                              aria-label={`Preço unitário de ${item.name}`}
                              value={item.unitPriceBrl === 0 ? '' : item.unitPriceBrl}
                              placeholder={item.referenceUnitPriceBrl.toFixed(2)}
                              onChange={(e) => setItemPrice(item.key, Number(e.target.value))}
                              className="w-24 px-2 py-1 text-right font-mono tabular-nums text-[11px] rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C]"
                            />
                          </td>
                          <td className="py-1.5 px-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {formatBrl(item.subtotalBrl)}
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  );
}
