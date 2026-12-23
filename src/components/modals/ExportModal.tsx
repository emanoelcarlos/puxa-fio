import { useState } from 'react';
import { DEFAULT_TITLE_BLOCK } from '../../constants/editor';
import type { TitleBlockInfo } from '../../types/project';
import {
  DEFAULT_TECHNICAL_PDF_OPTIONS,
  type TechnicalPdfOptions,
} from '../../utils/pdfExport';
import type { PdfOrientation, PdfPaperSize, PdfTechnicalScale } from '../../utils/pdfWriter';
import { Modal } from '../common/Modal';

type ExportFormat = 'png' | 'pdf' | 'svg' | 'dxf' | 'csv' | 'json';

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
  pdf: {
    tab: 'PDF',
    filename: 'planta-eletrica-puxafio.pdf',
    actionLabel: 'Exportar PDF',
    description:
      'Prancha técnica com margens ABNT, escala real (1:50 a 1:100), carimbo e suporte a múltiplos pavimentos.',
  },
  svg: {
    tab: 'SVG',
    filename: 'planta-eletrica.svg',
    actionLabel: 'Exportar SVG',
    description:
      'Vetor escalável com símbolos NBR 5444, cortes de abertura e traços de condutores para CAD ou Illustrator.',
  },
  dxf: {
    tab: 'DXF',
    filename: 'planta-eletrica-puxafio.dxf',
    actionLabel: 'Exportar DXF',
    description:
      'Desenho CAD 2D em metros compatível com AutoCAD e LibreCAD, organizado em camadas (ARQ_PAREDES, ELE_ILUMINACAO, ELE_TOMADAS, ELE_ELETRODUTOS, TEXTOS e COTAS).',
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
  floorCount?: number;
  onExportPng: () => void;
  onExportPdf?: (options: TechnicalPdfOptions) => void;
  onExportSvg: () => void;
  onExportDxf?: () => void;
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
  floorCount = 1,
  onExportPng,
  onExportPdf,
  onExportSvg,
  onExportDxf,
  onExportCsv,
  onExportJson,
}: ExportModalProps) {
  const [format, setFormat] = useState<ExportFormat>('png');
  const [pdfOptions, setPdfOptions] = useState<TechnicalPdfOptions>(DEFAULT_TECHNICAL_PDF_OPTIONS);
  const current = FORMAT_META[format];

  const handlePrimaryExport = () => {
    if (format === 'png') onExportPng();
    else if (format === 'pdf') onExportPdf?.(pdfOptions);
    else if (format === 'svg') onExportSvg();
    else if (format === 'dxf') onExportDxf?.();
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
          className="grid grid-cols-6 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700"
        >
          {(['png', 'pdf', 'svg', 'dxf', 'csv', 'json'] as ExportFormat[]).map((key) => {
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

        {format === 'pdf' && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Folha ABNT
                </span>
                <select
                  aria-label="Folha ABNT"
                  value={pdfOptions.paperSize}
                  onChange={(e) =>
                    setPdfOptions((prev) => ({
                      ...prev,
                      paperSize: e.target.value as PdfPaperSize,
                    }))
                  }
                  className="w-full px-2 py-1.5 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <option value="A4">A4</option>
                  <option value="A3">A3</option>
                  <option value="A2">A2</option>
                  <option value="A1">A1</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Orientação
                </span>
                <select
                  aria-label="Orientação"
                  value={pdfOptions.orientation}
                  onChange={(e) =>
                    setPdfOptions((prev) => ({
                      ...prev,
                      orientation: e.target.value as PdfOrientation,
                    }))
                  }
                  className="w-full px-2 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <option value="landscape">Paisagem</option>
                  <option value="portrait">Retrato</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Escala
                </span>
                <select
                  aria-label="Escala do PDF"
                  value={pdfOptions.scale}
                  onChange={(e) =>
                    setPdfOptions((prev) => ({
                      ...prev,
                      scale: e.target.value as PdfTechnicalScale,
                    }))
                  }
                  className="w-full px-2 py-1.5 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <option value="fit">Ajustar</option>
                  <option value="1:50">1:50</option>
                  <option value="1:75">1:75</option>
                  <option value="1:100">1:100</option>
                </select>
              </label>
            </div>

            <div className="space-y-2">
              {floorCount > 1 && (
                <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={pdfOptions.includeAllFloors}
                    onChange={(e) =>
                      setPdfOptions((prev) => ({ ...prev, includeAllFloors: e.target.checked }))
                    }
                    className="rounded accent-[#EA580C]"
                  />
                  <span>Incluir todos os pavimentos ({floorCount} folhas)</span>
                </label>
              )}
              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={pdfOptions.includeCircuits}
                  onChange={(e) =>
                    setPdfOptions((prev) => ({ ...prev, includeCircuits: e.target.checked }))
                  }
                  className="rounded accent-[#EA580C]"
                />
                <span>Incluir quadro de cargas na prancha</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={pdfOptions.includeLegend}
                  onChange={(e) =>
                    setPdfOptions((prev) => ({ ...prev, includeLegend: e.target.checked }))
                  }
                  className="rounded accent-[#EA580C]"
                />
                <span>Incluir legenda de simbologia NBR</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={pdfOptions.includeTitleBlock}
                  onChange={(e) =>
                    setPdfOptions((prev) => ({ ...prev, includeTitleBlock: e.target.checked }))
                  }
                  className="rounded accent-[#EA580C]"
                />
                <span>Incluir carimbo técnico ABNT</span>
              </label>
            </div>
          </div>
        )}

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
