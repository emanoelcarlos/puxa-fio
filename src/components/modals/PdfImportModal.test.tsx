import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PdfDocumentHandle } from '../../utils/pdfImport';
import { PdfImportModal } from './PdfImportModal';

describe('PdfImportModal (PF-27)', () => {
  it('previews pages, lets user switch pages, and confirms page import with scale calibration option', async () => {
    const user = userEvent.setup();
    const onConfirmPage = vi.fn();
    const renderPageToDataUrl = vi.fn(async (pageNum: number) => ({
      dataUrl: `data:image/png;base64,PAGE_${pageNum}`,
      width: 1200,
      height: 900,
    }));

    const handle: PdfDocumentHandle = {
      filename: 'arquitetonico.pdf',
      numPages: 3,
      renderPageToDataUrl,
      destroy: vi.fn(async () => {}),
    };

    render(
      <PdfImportModal pdfHandle={handle} onClose={vi.fn()} onConfirmPage={onConfirmPage} />
    );

    await waitFor(() =>
      expect(screen.getByAltText('Prévia da página 1')).toHaveAttribute(
        'src',
        'data:image/png;base64,PAGE_1'
      )
    );

    // Navigate to page 2
    await user.click(screen.getByRole('button', { name: 'Próxima página' }));
    await waitFor(() =>
      expect(screen.getByAltText('Prévia da página 2')).toHaveAttribute(
        'src',
        'data:image/png;base64,PAGE_2'
      )
    );

    // Confirm import of page 2 with default scale calibration enabled
    await user.click(screen.getByRole('button', { name: 'Inserir página 2' }));
    await waitFor(() =>
      expect(onConfirmPage).toHaveBeenCalledWith(
        { dataUrl: 'data:image/png;base64,PAGE_2', width: 1200, height: 900 },
        { startCalibration: true, pageNumber: 2 }
      )
    );
  });
});
