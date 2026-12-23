import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ExportModal } from './ExportModal';

describe('ExportModal', () => {
  it('switches formats via segmented tabs, shows room-grouping only when BOM is checked, and exports CSV', async () => {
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

    // Switch to CSV format tab and click primary export button
    await user.click(screen.getByRole('tab', { name: 'CSV' }));
    expect(screen.getByText('lista-materiais-puxafio.csv')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Exportar CSV' }));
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

  it('configures technical PDF options (paper, orientation, scale, multi-floor) and triggers export (PF-28)', async () => {
    const user = userEvent.setup();
    const onExportPdf = vi.fn();

    render(
      <ExportModal
        open
        onClose={vi.fn()}
        includeBomPng={true}
        setIncludeBomPng={vi.fn()}
        bomByRoomPng={false}
        setBomByRoomPng={vi.fn()}
        floorCount={2}
        onExportPng={vi.fn()}
        onExportPdf={onExportPdf}
        onExportSvg={vi.fn()}
        onExportCsv={vi.fn()}
        onExportJson={vi.fn()}
      />
    );

    await user.click(screen.getByRole('tab', { name: 'PDF' }));
    expect(screen.getByText('planta-eletrica-puxafio.pdf')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Folha ABNT'), 'A2');
    await user.selectOptions(screen.getByLabelText('Orientação'), 'portrait');
    await user.selectOptions(screen.getByLabelText('Escala do PDF'), '1:50');
    expect(screen.getByLabelText('Incluir todos os pavimentos (2 folhas)')).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Exportar PDF' }));
    expect(onExportPdf).toHaveBeenCalledWith(
      expect.objectContaining({
        paperSize: 'A2',
        orientation: 'portrait',
        scale: '1:50',
        includeAllFloors: true,
      })
    );
  });

  it('triggers DXF CAD export from the DXF tab (PF-35)', async () => {
    const user = userEvent.setup();
    const onExportDxf = vi.fn();

    render(
      <ExportModal
        open
        onClose={vi.fn()}
        includeBomPng={true}
        setIncludeBomPng={vi.fn()}
        bomByRoomPng={false}
        setBomByRoomPng={vi.fn()}
        onExportPng={vi.fn()}
        onExportSvg={vi.fn()}
        onExportDxf={onExportDxf}
        onExportCsv={vi.fn()}
        onExportJson={vi.fn()}
      />
    );

    await user.click(screen.getByRole('tab', { name: 'DXF' }));
    expect(screen.getByText('planta-eletrica-puxafio.dxf')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Exportar DXF' }));
    expect(onExportDxf).toHaveBeenCalledTimes(1);
  });
});
