import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ExportModal } from './ExportModal';

describe('ExportModal', () => {
  it('shows the room-grouping option only when including the BOM in PNG export', async () => {
    const user = userEvent.setup();
    const setBomByRoomPng = vi.fn();

    const { rerender } = render(
      <ExportModal
        open
        onClose={vi.fn()}
        includeBomPng={false}
        setIncludeBomPng={vi.fn()}
        bomByRoomPng={false}
        setBomByRoomPng={setBomByRoomPng}
        onExportPng={vi.fn()}
        onExportSvg={vi.fn()}
        onExportJson={vi.fn()}
      />
    );

    expect(screen.queryByLabelText('Listar materiais por cômodo')).not.toBeInTheDocument();

    rerender(
      <ExportModal
        open
        onClose={vi.fn()}
        includeBomPng={true}
        setIncludeBomPng={vi.fn()}
        bomByRoomPng={false}
        setBomByRoomPng={setBomByRoomPng}
        onExportPng={vi.fn()}
        onExportSvg={vi.fn()}
        onExportJson={vi.fn()}
      />
    );

    const byRoomCheckbox = screen.getByLabelText('Listar materiais por cômodo');
    expect(byRoomCheckbox).toBeInTheDocument();
    expect(byRoomCheckbox).not.toBeChecked();

    await user.click(byRoomCheckbox);
    expect(setBomByRoomPng).toHaveBeenCalledWith(true);
  });
});
