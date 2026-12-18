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
      title="Sobre o PuxaFio & Aviso Legal"
      maxWidthClass="max-w-2xl"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold transition"
        >
          Entendi
        </button>
      }
    >
      <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
        <p>
          <strong>PuxaFio</strong> é uma ferramenta auxiliar de desenho CAD 2D para plantas
          elétricas prediais, estimativa preliminar de cargas e lista de materiais por cômodo.
        </p>
        <div className="p-3 rounded-xl bg-[#EA580C]/10 border border-[#EA580C]/30">
          <strong className="text-[#9A3412] dark:text-[#FB923C]">
            Responsabilidade Técnica:
          </strong>{' '}
          Este software não substitui o dimensionamento elétrico completo nem a supervisão de um
          profissional habilitado (CREA / CFT).
        </div>
        <p>
          <strong>Normas:</strong> Inspirado nas referências ABNT NBR 5410, NBR 5444 e NBR IEC
          60617. Aplicação independente, sem vínculo ou afiliação com a ABNT.
        </p>
        <p>
          <strong>Privacidade:</strong> Armazenamento 100% local no navegador (
          <code>localStorage</code>). Nenhum dado de planta ou arquivo de projeto é enviado a
          servidores externos.
        </p>
      </div>
    </Modal>
  );
}
