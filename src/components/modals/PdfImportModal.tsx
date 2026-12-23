import { useEffect, useState } from 'react';
import type { PdfDocumentHandle, RenderedPdfPage } from '../../utils/pdfImport';
import { Modal } from '../common/Modal';

interface PdfImportModalProps {
  pdfHandle: PdfDocumentHandle | null;
  onClose: () => void;
  onConfirmPage: (page: RenderedPdfPage, options: { startCalibration: boolean; pageNumber: number }) => void;
}

export function PdfImportModal({ pdfHandle, onClose, onConfirmPage }: PdfImportModalProps) {
  const [pageNumber, setPageNumber] = useState(1);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [startCalibration, setStartCalibration] = useState(true);

  useEffect(() => {
    setPageNumber(1);
    setPreviewUrl(null);
    setPreviewError(null);
    setStartCalibration(true);
  }, [pdfHandle]);

  useEffect(() => {
    if (!pdfHandle) return;
    let cancelled = false;
    setIsLoadingPreview(true);
    setPreviewError(null);

    pdfHandle
      .renderPageToDataUrl(pageNumber, { maxDimensionPx: 640 })
      .then((res) => {
        if (!cancelled) {
          setPreviewUrl(res.dataUrl);
          setIsLoadingPreview(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewError('Não foi possível renderizar esta página do PDF.');
          setIsLoadingPreview(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [pdfHandle, pageNumber]);

  const handleConfirm = async () => {
    if (!pdfHandle || isConfirming) return;
    setIsConfirming(true);
    try {
      const rendered = await pdfHandle.renderPageToDataUrl(pageNumber, { maxDimensionPx: 1800 });
      onConfirmPage(rendered, { startCalibration, pageNumber });
    } catch {
      setPreviewError('Falha ao importar a página selecionada.');
    } finally {
      setIsConfirming(false);
    }
  };

  const numPages = pdfHandle?.numPages ?? 1;

  return (
    <Modal
      open={Boolean(pdfHandle)}
      onClose={onClose}
      title="Importar Planta em PDF"
      maxWidthClass="max-w-lg"
      footer={
        <div className="w-full flex items-center justify-between gap-3">
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {pdfHandle?.filename}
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
              disabled={isConfirming || Boolean(previewError)}
              onClick={handleConfirm}
              className="px-4 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-50 text-white text-xs font-semibold transition"
            >
              {isConfirming ? 'Renderizando...' : `Inserir página ${pageNumber}`}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-600 dark:text-slate-300">
            Selecione a página da planta baixa ({numPages} {numPages === 1 ? 'página' : 'páginas'})
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              aria-label="Página anterior"
              disabled={pageNumber <= 1}
              onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
              className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-mono disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              ←
            </button>
            <select
              aria-label="Página do PDF"
              value={String(pageNumber)}
              onChange={(e) => setPageNumber(Number(e.target.value))}
              className="px-2 py-1 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
            >
              {Array.from({ length: numPages }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  Pág. {n} / {numPages}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label="Próxima página"
              disabled={pageNumber >= numPages}
              onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
              className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-mono disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              →
            </button>
          </div>
        </div>

        <div className="h-60 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-hidden p-2">
          {previewError ? (
            <p className="text-xs text-rose-600 dark:text-rose-400 text-center px-4">{previewError}</p>
          ) : isLoadingPreview || !previewUrl ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">Carregando prévia...</p>
          ) : (
            <img
              src={previewUrl}
              alt={`Prévia da página ${pageNumber}`}
              className="max-h-full max-w-full object-contain rounded shadow-xs bg-white"
            />
          )}
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={startCalibration}
            onChange={(e) => setStartCalibration(e.target.checked)}
            className="rounded accent-[#EA580C]"
          />
          <span>Iniciar calibração de escala (2 pontos) após inserir</span>
        </label>
      </div>
    </Modal>
  );
}
