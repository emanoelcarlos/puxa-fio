import { Modal } from '../common/Modal';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  includeBomPng: boolean;
  setIncludeBomPng: (value: boolean) => void;
  onExportPng: () => void;
  onExportSvg: () => void;
  onExportJson: () => void;
}

export function ExportModal({
  open,
  onClose,
  includeBomPng,
  setIncludeBomPng,
  onExportPng,
  onExportSvg,
  onExportJson,
}: ExportModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Exportar Projeto">
      <div className="space-y-2.5">
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
          <button
            type="button"
            onClick={onExportPng}
            className="w-full flex items-center justify-between text-left"
          >
            <div>
              <div className="font-semibold text-xs">Imagem PNG (Alta Resolução)</div>
              <div className="text-[11px] text-slate-500">Pronta para impressão ou relatórios</div>
            </div>
            <span className="font-mono text-xs px-2 py-1 rounded bg-[#EA580C]/15 text-[#C2410C] dark:text-[#FB923C] font-bold">
              .PNG
            </span>
          </button>
          <label className="flex items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-[11px] cursor-pointer">
            <input
              type="checkbox"
              checked={includeBomPng}
              onChange={(e) => setIncludeBomPng(e.target.checked)}
              className="rounded accent-[#EA580C]"
            />
            <span>Incluir Lista de Materiais na imagem</span>
          </label>
        </div>

        <button
          type="button"
          onClick={onExportSvg}
          className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#EA580C] flex items-center justify-between text-left transition"
        >
          <div>
            <div className="font-semibold text-xs">Gráfico Vetorial Escalável</div>
            <div className="text-[11px] text-slate-500">Ideal para CAD ou Illustrator</div>
          </div>
          <span className="font-mono text-xs px-2 py-1 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400 font-bold">
            .SVG
          </span>
        </button>

        <button
          type="button"
          onClick={onExportJson}
          className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#EA580C] flex items-center justify-between text-left transition"
        >
          <div>
            <div className="font-semibold text-xs">Salvar Projeto (.JSON)</div>
            <div className="text-[11px] text-slate-500">Arquivo editável de backup</div>
          </div>
          <span className="font-mono text-xs px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
            .JSON
          </span>
        </button>
      </div>
    </Modal>
  );
}
