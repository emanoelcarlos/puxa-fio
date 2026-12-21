import { BrandLogo } from '../common/BrandLogo';
import { Modal } from '../common/Modal';

interface AboutModalProps {
  open: boolean;
  onClose: () => void;
}

export function AboutModal({ open, onClose }: AboutModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Sobre o PuxaFio"
      maxWidthClass="max-w-md"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold transition"
        >
          Entendi
        </button>
      }
    >
      <div className="space-y-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <BrandLogo size={36} />
          <div>
            <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
              Puxa<span className="text-[#EA580C]">Fio</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              CAD Elétrico 2D | NBR 5410 / 5444
            </div>
          </div>
        </div>

        <p>
          Ferramenta auxiliar para desenho de plantas elétricas prediais, estimativa preliminar de
          cargas, cabeamento e lista de materiais por cômodo.
        </p>

        <dl className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
          <div className="py-2.5 space-y-0.5">
            <dt className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">
              Responsabilidade Técnica
            </dt>
            <dd className="text-[11px] text-slate-500 dark:text-slate-400">
              Não substitui o dimensionamento elétrico completo nem a supervisão de um profissional
              habilitado (CREA / CFT).
            </dd>
          </div>
          <div className="py-2.5 space-y-0.5">
            <dt className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">
              Normas de Referência
            </dt>
            <dd className="text-[11px] text-slate-500 dark:text-slate-400">
              Inspirado nas ABNT NBR 5410, NBR 5444 e NBR IEC 60617. Aplicação independente, sem
              vínculo com a ABNT.
            </dd>
          </div>
          <div className="pt-2.5 space-y-0.5">
            <dt className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">
              Privacidade
            </dt>
            <dd className="text-[11px] text-slate-500 dark:text-slate-400">
              Armazenamento 100% local no navegador (<code>localStorage</code>). Nenhum projeto é
              enviado a servidores externos.
            </dd>
          </div>
        </dl>
      </div>
    </Modal>
  );
}
