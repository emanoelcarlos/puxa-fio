export interface RenderedPdfPage {
  dataUrl: string;
  width: number;
  height: number;
}

export interface PdfDocumentHandle {
  filename: string;
  numPages: number;
  renderPageToDataUrl: (
    pageNumber: number,
    options?: { maxDimensionPx?: number; mimeType?: 'image/png' | 'image/jpeg'; quality?: number }
  ) => Promise<RenderedPdfPage>;
  destroy: () => Promise<void>;
}

export function isPdfFile(file: Pick<File, 'name' | 'type'> | null | undefined): boolean {
  if (!file) return false;
  if (file.type === 'application/pdf') return true;
  return /\.pdf$/i.test(file.name || '');
}

export function computePdfRenderScale(
  pageWidthPt: number,
  pageHeightPt: number,
  maxDimensionPx = 1800
): number {
  const longest = Math.max(1, pageWidthPt, pageHeightPt);
  const raw = maxDimensionPx / longest;
  return Math.max(0.5, Math.min(4, raw));
}

let workerInitialized = false;

async function loadPdfJs() {
  const pdfjs = await import('pdfjs-dist');
  if (!workerInitialized) {
    const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
    workerInitialized = true;
  }
  return pdfjs;
}

export async function loadPdfDocument(file: File): Promise<PdfDocumentHandle> {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data });
  const pdfDoc = await loadingTask.promise;

  return {
    filename: file.name || 'planta.pdf',
    numPages: pdfDoc.numPages,
    async renderPageToDataUrl(pageNumber, options = {}) {
      const clampedPage = Math.max(1, Math.min(pdfDoc.numPages, Math.floor(pageNumber)));
      const page = await pdfDoc.getPage(clampedPage);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = computePdfRenderScale(
        baseViewport.width,
        baseViewport.height,
        options.maxDimensionPx ?? 1800
      );
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not acquire 2D canvas context for PDF rendering');
      }

      // Solid white background so architectural vector PDFs remain crisp in dark mode
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: ctx,
        canvas,
        viewport,
      }).promise;

      const mimeType = options.mimeType ?? 'image/png';
      const dataUrl =
        mimeType === 'image/jpeg'
          ? canvas.toDataURL('image/jpeg', options.quality ?? 0.9)
          : canvas.toDataURL('image/png');

      return {
        dataUrl,
        width: canvas.width,
        height: canvas.height,
      };
    },
    async destroy() {
      await loadingTask.destroy();
    },
  };
}
