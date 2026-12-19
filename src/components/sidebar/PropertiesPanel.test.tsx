import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_PROJECT_STATE, STORAGE_KEY } from '../../constants/editor';
import { ProjectProvider } from '../../context/ProjectContext';
import { normalizeSymbol, normalizeWall } from '../../utils/normalize';
import { PropertiesPanel } from './PropertiesPanel';

describe('PropertiesPanel', () => {
  it('shows empty state with keyboard shortcuts when nothing is selected', () => {
    render(
      <ProjectProvider>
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

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...EMPTY_PROJECT_STATE, symbols: [sym] })
    );

    render(
      <ProjectProvider>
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...EMPTY_PROJECT_STATE }));

    render(
      <ProjectProvider>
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

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...EMPTY_PROJECT_STATE,
        symbols: [
          normalizeSymbol({ id: 's1', type: 'light_ceiling', x: 100, y: 100 }),
          normalizeSymbol({ id: 's2', type: 'outlet_low', x: 140, y: 100 }),
        ],
      })
    );

    render(
      <ProjectProvider>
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

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...EMPTY_PROJECT_STATE, symbols: [door] }));

    render(
      <ProjectProvider>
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
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}').symbols[0].widthMeters).toBe(0.9);
  });

  it('edits exact wall length in meters from the PropertiesPanel', async () => {
    const user = userEvent.setup();
    const wall = normalizeWall({ id: 'w1', x1: 0, y1: 0, x2: 120, y2: 0 }); // 2.00 m

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...EMPTY_PROJECT_STATE, walls: [wall] }));

    render(
      <ProjectProvider>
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
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}').walls[0].x2).toBeCloseTo(210, 4);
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

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...EMPTY_PROJECT_STATE, images: [img] }));

    const { rerender } = render(
      <ProjectProvider>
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
      <ProjectProvider>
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...EMPTY_PROJECT_STATE, symbols: [sym] }));

    const { rerender } = render(
      <ProjectProvider>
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
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}').symbols[0].locked).toBe(true);
    expect(screen.getByText(/Elemento bloqueado/)).toBeInTheDocument();

    // When nothing is selected, empty state shows locked count + Desbloquear todos
    rerender(
      <ProjectProvider>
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
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}').symbols[0].locked).toBe(false);
  });
});
