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
      title="About PuxaFio & Legal Notice"
      maxWidthClass="max-w-2xl"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold transition"
        >
          Got it
        </button>
      }
    >
      <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
        <p>
          <strong>PuxaFio</strong> is an auxiliary 2D CAD drafting tool for building electrical
          floor plans, preliminary load calculations, and room-by-room bills of materials.
        </p>
        <div className="p-3 rounded-xl bg-[#EA580C]/10 border border-[#EA580C]/30">
          <strong className="text-[#9A3412] dark:text-[#FB923C]">
            Engineering Responsibility:
          </strong>{' '}
          This software does not replace full engineering calculations or the supervision of a
          licensed electrical professional.
        </div>
        <p>
          <strong>Standards:</strong> Inspired by ABNT NBR 5410, NBR 5444, and NBR IEC 60617
          references. Independent application, not affiliated with ABNT.
        </p>
        <p>
          <strong>Privacy:</strong> 100% local browser storage (<code>localStorage</code>). No floor
          plan data or project files are sent to external servers.
        </p>
      </div>
    </Modal>
  );
}
