import { useState } from 'react';
import { DEFAULT_TITLE_BLOCK } from '../../constants/editor';
import type { TitleBlockInfo } from '../../types/project';
import { Modal } from '../common/Modal';

type ExportFormat = 'png' | 'svg' | 'csv' | 'json';

const FORMAT_META: Record<
  ExportFormat,
  { tab: string; filename: string; actionLabel: string; description: string }
> = {
  png: {
    tab: 'PNG',
    filename: 'planta-eletrica.png',
    actionLabel: 'Exportar PNG',
    description: 'Imagem em alta resolução pronta para impressão ou envio ao cliente.',
  },
  svg: {
    tab: 'SVG',
    filename: 'planta-eletrica.svg',
    actionLabel: 'Exportar SVG',
    description:
      'Vetor escalável com símbolos NBR 5444, cortes de abertura e traços de condutores para CAD ou Illustrator.',
  },
  csv: {
    tab: 'CSV',
    filename: 'lista-materiais-puxafio.csv',
    actionLabel: 'Exportar CSV',
    description:
      'Planilha compatível com Excel (UTF-8) contendo resumo elétrico, quadro de circuitos, cabeamento e lista de materiais.',
  },
  json: {
    tab: 'JSON',
    filename: 'puxafio-projeto.json',
    actionLabel: 'Salvar JSON',
    description:
      'Arquivo editável completo do projeto (incluindo pavimentos, tensões e carimbo) para backup ou reimportação.',
  },
};

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  includeBomPng: boolean;
  setIncludeBomPng: (value: boolean) => void;
  bomByRoomPng: boolean;
  setBomByRoomPng: (value: boolean) => void;
  includeLegendPng?: boolean;
  setIncludeLegendPng?: (value: boolean) => void;
  includeTitleBlockPng?: boolean;
  setIncludeTitleBlockPng?: (value: boolean) => void;
  titleBlock?: TitleBlockInfo;
  onChangeTitleBlock?: (patch: Partial<TitleBlockInfo>) => void;
  onExportPng: () => void;
  onExportSvg: () => void;
  onExportCsv: () => void;
  onExportJson: () => void;
}

export function ExportModal({
  open,
  onClose,
  includeBomPng,
  setIncludeBomPng,
  bomByRoomPng,
  setBomByRoomPng,
  includeLegendPng = false,
  setIncludeLegendPng,
  includeTitleBlockPng = false,
  setIncludeTitleBlockPng,
  titleBlock = DEFAULT_TITLE_BLOCK,
  onChangeTitleBlock,
  onExportPng,
  onExportSvg,
  onExportCsv,
  onExportJson,
}: ExportModalProps) {
  const [format, setFormat] = useState<ExportFormat>('png');
  const current = FORMAT_META[format];

  const handlePrimaryExport = () => {
    if (format === 'png') onExportPng();
    else if (format === 'svg') onExportSvg();
    else if (format === 'csv') onExportCsv();
    else onExportJson();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Exportar Projeto"
      maxWidthClass="max-w-lg"
      footer={
        <div className="w-full flex items-center justify-between gap-3">
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {current.filename}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handlePrimaryExport}
              className="px-4 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold transition"
            >
              {current.actionLabel}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Segmented format selector */}
        <div
          role="tablist"
          aria-label="Formato de exportação"
          className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700"
        >
          {(['png', 'svg', 'csv', 'json'] as ExportFormat[]).map((key) => {
            const active = format === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFormat(key)}
                className={`py-1.5 rounded-lg text-xs font-mono font-semibold transition ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-[#C2410C] dark:text-[#FB923C] shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {FORMAT_META[key].tab}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {current.description}
        </p>

        {format === 'png' && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeBomPng}
                onChange={(e) => setIncludeBomPng(e.target.checked)}
                className="rounded accent-[#EA580C]"
              />
              <span>Incluir Lista de Materiais na imagem</span>
            </label>
            {includeBomPng && (
              <label className="flex items-center gap-2.5 pl-6 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={bomByRoomPng}
                  onChange={(e) => setBomByRoomPng(e.target.checked)}
                  className="rounded accent-[#EA580C]"
                />
                <span>Listar materiais por cômodo</span>
              </label>
            )}
            {setIncludeLegendPng && (
              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeLegendPng}
                  onChange={(e) => setIncludeLegendPng(e.target.checked)}
                  className="rounded accent-[#EA580C]"
                />
                <span>Incluir legenda de simbologia NBR</span>
              </label>
            )}
            {setIncludeTitleBlockPng && (
              <div className="space-y-2.5">
                <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeTitleBlockPng}
                    onChange={(e) => setIncludeTitleBlockPng(e.target.checked)}
                    className="rounded accent-[#EA580C]"
                  />
                  <span>Incluir carimbo técnico (selo)</span>
                </label>
                {includeTitleBlockPng && onChangeTitleBlock && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-6 pt-0.5">
                    <div>
                      <label htmlFor="tb-client" className="block text-[11px] text-slate-500 mb-1">
                        Cliente
                      </label>
                      <input
                        id="tb-client"
                        type="text"
                        aria-label="Cliente"
                        value={titleBlock.client}
                        onChange={(e) => onChangeTitleBlock({ client: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C] select-text"
                      />
                    </div>
                    <div>
                      <label htmlFor="tb-address" className="block text-[11px] text-slate-500 mb-1">
                        Obra / Endereço
                      </label>
                      <input
                        id="tb-address"
                        type="text"
                        aria-label="Obra / Endereço"
                        value={titleBlock.address}
                        onChange={(e) => onChangeTitleBlock({ address: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C] select-text"
                      />
                    </div>
                    <div>
                      <label htmlFor="tb-engineer" className="block text-[11px] text-slate-500 mb-1">
                        Responsável Técnico
                      </label>
                      <input
                        id="tb-engineer"
                        type="text"
                        aria-label="Responsável Técnico"
                        value={titleBlock.engineer}
                        onChange={(e) => onChangeTitleBlock({ engineer: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C] select-text"
                      />
                    </div>
                    <div>
                      <label htmlFor="tb-crea" className="block text-[11px] text-slate-500 mb-1">
                        CREA / CFT
                      </label>
                      <input
                        id="tb-crea"
                        type="text"
                        aria-label="CREA / CFT"
                        value={titleBlock.crea}
                        onChange={(e) => onChangeTitleBlock({ crea: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C] select-text"
                      />
                    </div>
                    <div>
                      <label htmlFor="tb-scale" className="block text-[11px] text-slate-500 mb-1">
                        Escala
                      </label>
                      <input
                        id="tb-scale"
                        type="text"
                        aria-label="Escala"
                        placeholder="1:50"
                        value={titleBlock.scale}
                        onChange={(e) => onChangeTitleBlock({ scale: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C] select-text"
                      />
                    </div>
                    <div>
                      <label htmlFor="tb-date" className="block text-[11px] text-slate-500 mb-1">
                        Data
                      </label>
                      <input
                        id="tb-date"
                        type="text"
                        aria-label="Data"
                        placeholder="Automática"
                        value={titleBlock.date}
                        onChange={(e) => onChangeTitleBlock({ date: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C] select-text"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
