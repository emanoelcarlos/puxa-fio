import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ExportModal } from './ExportModal';

describe('ExportModal', () => {
  it('shows the room-grouping option only when including the BOM in PNG export and triggers CSV export', async () => {
    const user = userEvent.setup();
    const setBomByRoomPng = vi.fn();
    const onExportCsv = vi.fn();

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
        onExportCsv={onExportCsv}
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
        onExportCsv={onExportCsv}
        onExportJson={vi.fn()}
      />
    );

    const byRoomCheckbox = screen.getByLabelText('Listar materiais por cômodo');
    expect(byRoomCheckbox).toBeInTheDocument();
    expect(byRoomCheckbox).not.toBeChecked();

    await user.click(byRoomCheckbox);
    expect(setBomByRoomPng).toHaveBeenCalledWith(true);

    await user.click(screen.getByRole('button', { name: /Planilha CSV/i }));
    expect(onExportCsv).toHaveBeenCalledTimes(1);
  });

  it('toggles NBR legend and technical title block fields in ExportModal', async () => {
    const user = userEvent.setup();
    const setIncludeLegendPng = vi.fn();
    const setIncludeTitleBlockPng = vi.fn();
    const onChangeTitleBlock = vi.fn();

    const { rerender } = render(
      <ExportModal
        open
        onClose={vi.fn()}
        includeBomPng={true}
        setIncludeBomPng={vi.fn()}
        bomByRoomPng={false}
        setBomByRoomPng={vi.fn()}
        includeLegendPng={false}
        setIncludeLegendPng={setIncludeLegendPng}
        includeTitleBlockPng={false}
        setIncludeTitleBlockPng={setIncludeTitleBlockPng}
        onChangeTitleBlock={onChangeTitleBlock}
        onExportPng={vi.fn()}
        onExportSvg={vi.fn()}
        onExportCsv={vi.fn()}
        onExportJson={vi.fn()}
      />
    );

    expect(screen.queryByLabelText('Cliente')).not.toBeInTheDocument();

    await user.click(screen.getByLabelText('Incluir legenda de simbologia NBR'));
    expect(setIncludeLegendPng).toHaveBeenCalledWith(true);

    await user.click(screen.getByLabelText('Incluir carimbo técnico (selo)'));
    expect(setIncludeTitleBlockPng).toHaveBeenCalledWith(true);

    rerender(
      <ExportModal
        open
        onClose={vi.fn()}
        includeBomPng={true}
        setIncludeBomPng={vi.fn()}
        bomByRoomPng={false}
        setBomByRoomPng={vi.fn()}
        includeLegendPng={true}
        setIncludeLegendPng={setIncludeLegendPng}
        includeTitleBlockPng={true}
        setIncludeTitleBlockPng={setIncludeTitleBlockPng}
        onChangeTitleBlock={onChangeTitleBlock}
        onExportPng={vi.fn()}
        onExportSvg={vi.fn()}
        onExportCsv={vi.fn()}
        onExportJson={vi.fn()}
      />
    );

    await user.type(screen.getByLabelText('Cliente'), 'A');
    expect(onChangeTitleBlock).toHaveBeenCalledWith({ client: 'A' });
  });
});
