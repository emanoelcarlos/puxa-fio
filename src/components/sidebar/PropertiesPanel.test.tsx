import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_PROJECT_STATE } from '../../constants/editor';
import { ProjectProvider } from '../../context/ProjectContext';
import {
  normalizeConduit,
  normalizeDimension,
  normalizeSymbol,
  normalizeWall,
} from '../../utils/normalize';
import { loadProjectLibrary } from '../../utils/projectStorage';
import { PropertiesPanel } from './PropertiesPanel';

describe('PropertiesPanel', () => {
  it('shows empty state with keyboard shortcuts when nothing is selected', () => {
    render(
      <ProjectProvider initialDoc={{ ...EMPTY_PROJECT_STATE }}>
        <PropertiesPanel
          selectedItems={[]}
          onDeleteSelected={vi.fn()}
          onFlipSelected={vi.fn()}
          onGroup={vi.fn()}
          onUngroup={vi.fn()}
          onChangeLayer={vi.fn()}
        />
      </ProjectProvider>
    );

    expect(screen.getByText('Nenhum elemento selecionado')).toBeInTheDocument();
    expect(screen.getByText('Atalhos úteis:')).toBeInTheDocument();
  });

  it('edits single symbol properties and multi-gang switch sections', async () => {
    const user = userEvent.setup();
    const sym = normalizeSymbol({
      id: 'sw1',
      type: 'switch_simple',
      x: 100,
      y: 100,
      circuit: 'C1',
      power: 0,
      command: 'a',
    });

    render(
      <ProjectProvider initialDoc={{ ...EMPTY_PROJECT_STATE, symbols: [sym] }}>
        <PropertiesPanel
          selectedItems={[{ id: 'sw1', kind: 'symbol' }]}
          onDeleteSelected={vi.fn()}
          onFlipSelected={vi.fn()}
          onGroup={vi.fn()}
          onUngroup={vi.fn()}
          onChangeLayer={vi.fn()}
        />
      </ProjectProvider>
    );

    expect(screen.getByText('Interruptor Simples (1S)')).toBeInTheDocument();
    expect(screen.getByText('Teclas / Seções (1)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '+ Tecla' }));
    expect(screen.getByText('Teclas / Seções (2)')).toBeInTheDocument();
  });

  it('renders empty state when selectedItems holds a stale ID', () => {
    render(
      <ProjectProvider initialDoc={{ ...EMPTY_PROJECT_STATE }}>
        <PropertiesPanel
          selectedItems={[{ id: 'missing_id', kind: 'symbol' }]}
          onDeleteSelected={vi.fn()}
          onFlipSelected={vi.fn()}
          onGroup={vi.fn()}
          onUngroup={vi.fn()}
          onChangeLayer={vi.fn()}
        />
      </ProjectProvider>
    );

    expect(screen.getByText('Nenhum elemento selecionado')).toBeInTheDocument();
  });

  it('renders multi-selection actions and invokes callbacks', async () => {
    const user = userEvent.setup();
    const onGroup = vi.fn();
    const onDeleteSelected = vi.fn();
    const onAlignSelected = vi.fn();

    const doc = {
      ...EMPTY_PROJECT_STATE,
      symbols: [
        normalizeSymbol({ id: 's1', type: 'light_ceiling', x: 100, y: 100 }),
        normalizeSymbol({ id: 's2', type: 'outlet_low', x: 140, y: 100 }),
      ],
    };

    render(
      <ProjectProvider initialDoc={doc}>
        <PropertiesPanel
          selectedItems={[
            { id: 's1', kind: 'symbol' },
            { id: 's2', kind: 'symbol' },
          ]}
          onDeleteSelected={onDeleteSelected}
          onFlipSelected={vi.fn()}
          onAlignSelected={onAlignSelected}
          onGroup={onGroup}
          onUngroup={vi.fn()}
          onChangeLayer={vi.fn()}
        />
      </ProjectProvider>
    );

    expect(screen.getByText('2 elementos selecionados')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Agrupar (Ctrl+G)' }));
    expect(onGroup).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Esquerda' }));
    expect(onAlignSelected).toHaveBeenCalledWith('left');
    expect(screen.getByRole('button', { name: 'Distribuir Horiz.' })).toBeDisabled();

    await user.click(screen.getByTitle('Excluir (Del)'));
    expect(onDeleteSelected).toHaveBeenCalledTimes(1);
  });

  it('edits door width in centimeters via input and preset buttons', async () => {
    const user = userEvent.setup();
    const door = normalizeSymbol({ id: 'd1', type: 'door', x: 100, y: 100, widthMeters: 0.8 });

    render(
      <ProjectProvider initialDoc={{ ...EMPTY_PROJECT_STATE, symbols: [door] }}>
        <PropertiesPanel
          selectedItems={[{ id: 'd1', kind: 'symbol' }]}
          onDeleteSelected={vi.fn()}
          onFlipSelected={vi.fn()}
          onGroup={vi.fn()}
          onUngroup={vi.fn()}
          onChangeLayer={vi.fn()}
        />
      </ProjectProvider>
    );

    const input = screen.getByLabelText('Largura da Porta (cm)') as HTMLInputElement;
    expect(input.value).toBe('80');

    await user.click(screen.getByRole('button', { name: '90 cm' }));
    expect(input.value).toBe('90');
    await waitFor(async () => {
      const lib = await loadProjectLibrary();
      expect(lib.projects[0].doc.symbols[0].widthMeters).toBe(0.9);
    });
  });

  it('edits exact wall length in meters from the PropertiesPanel', async () => {
    const user = userEvent.setup();
    const wall = normalizeWall({ id: 'w1', x1: 0, y1: 0, x2: 120, y2: 0 }); // 2.00 m

    render(
      <ProjectProvider initialDoc={{ ...EMPTY_PROJECT_STATE, walls: [wall] }}>
        <PropertiesPanel
          selectedItems={[{ id: 'w1', kind: 'wall' }]}
          onDeleteSelected={vi.fn()}
          onFlipSelected={vi.fn()}
          onGroup={vi.fn()}
          onUngroup={vi.fn()}
          onChangeLayer={vi.fn()}
        />
      </ProjectProvider>
    );

    const input = screen.getByLabelText('Comprimento (m)') as HTMLInputElement;
    expect(input.value).toBe('2.00');

    await user.clear(input);
    await user.type(input, '3.5');
    await waitFor(async () => {
      const lib = await loadProjectLibrary();
      expect(lib.projects[0].doc.walls[0].x2).toBeCloseTo(210, 4);
    });
  });

  it('starts and cancels 2-point scale calibration for a selected reference image', async () => {
    const user = userEvent.setup();
    const onStartImageCalibration = vi.fn();
    const onCancelImageCalibration = vi.fn();
    const img = {
      id: 'img1',
      src: 'data:image/png;base64,abc',
      x: 50,
      y: 50,
      width: 300,
      height: 200,
      opacity: 0.65,
      locked: false,
      zIndex: 0,
    };

    const doc = { ...EMPTY_PROJECT_STATE, images: [img] };

    const { rerender } = render(
      <ProjectProvider initialDoc={doc}>
        <PropertiesPanel
          selectedItems={[{ id: 'img1', kind: 'image' }]}
          onDeleteSelected={vi.fn()}
          onFlipSelected={vi.fn()}
          onGroup={vi.fn()}
          onUngroup={vi.fn()}
          onChangeLayer={vi.fn()}
          calibratingImageId={null}
          onStartImageCalibration={onStartImageCalibration}
          onCancelImageCalibration={onCancelImageCalibration}
        />
      </ProjectProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Calibrar escala (2 pontos)' }));
    expect(onStartImageCalibration).toHaveBeenCalledWith('img1');

    rerender(
      <ProjectProvider initialDoc={doc}>
        <PropertiesPanel
          selectedItems={[{ id: 'img1', kind: 'image' }]}
          onDeleteSelected={vi.fn()}
          onFlipSelected={vi.fn()}
          onGroup={vi.fn()}
          onUngroup={vi.fn()}
          onChangeLayer={vi.fn()}
          calibratingImageId="img1"
          onStartImageCalibration={onStartImageCalibration}
          onCancelImageCalibration={onCancelImageCalibration}
        />
      </ProjectProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Cancelar calibração' }));
    expect(onCancelImageCalibration).toHaveBeenCalledTimes(1);
  });

  it('locks and unlocks elements from PropertiesPanel and unlocks all from empty state', async () => {
    const user = userEvent.setup();
    const sym = normalizeSymbol({ id: 's1', type: 'light_ceiling', x: 100, y: 100 });
    const doc = { ...EMPTY_PROJECT_STATE, symbols: [sym] };

    const { rerender } = render(
      <ProjectProvider initialDoc={doc}>
        <PropertiesPanel
          selectedItems={[{ id: 's1', kind: 'symbol' }]}
          onDeleteSelected={vi.fn()}
          onFlipSelected={vi.fn()}
          onGroup={vi.fn()}
          onUngroup={vi.fn()}
          onChangeLayer={vi.fn()}
        />
      </ProjectProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Bloquear elemento' }));
    await waitFor(async () => {
      const lib = await loadProjectLibrary();
      expect(lib.projects[0].doc.symbols[0].locked).toBe(true);
    });
    expect(screen.getByText(/Elemento bloqueado/)).toBeInTheDocument();

    // When nothing is selected, empty state shows locked count + Desbloquear todos
    rerender(
      <ProjectProvider initialDoc={doc}>
        <PropertiesPanel
          selectedItems={[]}
          onDeleteSelected={vi.fn()}
          onFlipSelected={vi.fn()}
          onGroup={vi.fn()}
          onUngroup={vi.fn()}
          onChangeLayer={vi.fn()}
        />
      </ProjectProvider>
    );

    expect(screen.getByText('1 elemento bloqueado')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Desbloquear todos' }));
    await waitFor(async () => {
      const lib = await loadProjectLibrary();
      expect(lib.projects[0].doc.symbols[0].locked).toBe(false);
    });
  });

  it('edits conduit material and nominal diameter and offers 1-click upgrade when overfilled (PF-22)', async () => {
    const user = userEvent.setup();
    const conduit = normalizeConduit({
      id: 'c1',
      x1: 0,
      y1: 0,
      x2: 120,
      y2: 0,
      cx: 60,
      cy: 0,
      material: 'corrugated',
      diameterMm: 20,
      gauge: '6,0mm²',
      wires: { phase: 3, neutral: 1, ground: 1, returnW: 0 },
    });

    render(
      <ProjectProvider initialDoc={{ ...EMPTY_PROJECT_STATE, conduits: [conduit] }}>
        <PropertiesPanel
          selectedItems={[{ id: 'c1', kind: 'conduit' }]}
          onDeleteSelected={vi.fn()}
          onFlipSelected={vi.fn()}
          onGroup={vi.fn()}
          onUngroup={vi.fn()}
          onChangeLayer={vi.fn()}
        />
      </ProjectProvider>
    );

    expect(screen.getByText('Acima do limite NBR 5410')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Tipo de Eletroduto'), 'rigid');
    await user.click(screen.getByRole('button', { name: 'Usar Ø 25 mm' }));

    await waitFor(async () => {
      const lib = await loadProjectLibrary();
      expect(lib.projects[0].doc.conduits[0].material).toBe('rigid');
      expect(lib.projects[0].doc.conduits[0].diameterMm).toBe(25);
    });
    expect(screen.queryByText('Acima do limite NBR 5410')).not.toBeInTheDocument();
  });

  it('edits permanent dimension custom label and displays measured length (PF-31)', async () => {
    const user = userEvent.setup();
    const dim = normalizeDimension({
      id: 'dim1',
      x1: 0,
      y1: 0,
      x2: 180,
      y2: 0,
      offsetPx: 18,
    });

    render(
      <ProjectProvider initialDoc={{ ...EMPTY_PROJECT_STATE, dimensions: [dim] }}>
        <PropertiesPanel
          selectedItems={[{ id: 'dim1', kind: 'dimension' }]}
          onDeleteSelected={vi.fn()}
          onFlipSelected={vi.fn()}
          onGroup={vi.fn()}
          onUngroup={vi.fn()}
          onChangeLayer={vi.fn()}
        />
      </ProjectProvider>
    );

    expect(screen.getByText('Cota (3,00 m)')).toBeInTheDocument();
    const labelInput = screen.getByLabelText('Texto personalizado (opcional)');
    await user.type(labelInput, 'Vão 3,00m');

    await waitFor(async () => {
      const lib = await loadProjectLibrary();
      expect(lib.projects[0].doc.dimensions?.[0].customLabel).toBe('Vão 3,00m');
    });
  });

  it('applies automatic conduit wire suggestion in 1 click from PropertiesPanel (PF-33)', async () => {
    const user = userEvent.setup();
    const light = normalizeSymbol({ id: 'l1', type: 'light_ceiling', x: 100, y: 100, circuit: 'C1', power: 100 });
    const sw = normalizeSymbol({ id: 'sw1', type: 'switch_simple', x: 100, y: 200, circuit: 'C1', power: 0 });
    const conduit = normalizeConduit({
      id: 'c1',
      x1: 100,
      y1: 100,
      x2: 100,
      y2: 200,
      cx: 100,
      cy: 150,
      circuit: 'C1',
      gauge: '2,5mm²',
      startSymbolId: 'l1',
      endSymbolId: 'sw1',
      wires: { phase: 1, neutral: 1, ground: 1, returnW: 0 },
    });

    render(
      <ProjectProvider initialDoc={{ ...EMPTY_PROJECT_STATE, symbols: [light, sw], conduits: [conduit] }}>
        <PropertiesPanel
          selectedItems={[{ id: 'c1', kind: 'conduit' }]}
          onDeleteSelected={vi.fn()}
          onFlipSelected={vi.fn()}
          onGroup={vi.fn()}
          onUngroup={vi.fn()}
          onChangeLayer={vi.fn()}
        />
      </ProjectProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Sugerir condutores' }));

    await waitFor(async () => {
      const lib = await loadProjectLibrary();
      expect(lib.projects[0].doc.conduits[0].wires).toEqual({
        phase: 1,
        neutral: 0,
        ground: 0,
        returnW: 1,
      });
      expect(lib.projects[0].doc.conduits[0].gauge).toBe('1,5mm²');
    });
  });
});
