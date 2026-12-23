import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_PROJECT_STATE } from '../../constants/editor';
import { ProjectProvider } from '../../context/ProjectContext';
import { normalizeConduit, normalizeSymbol, normalizeText } from '../../utils/normalize';
import { SchedulePanel } from './SchedulePanel';

describe('SchedulePanel', () => {
  it('displays circuit summary, toggles BOM by room, and selects matching symbols on click', async () => {
    const user = userEvent.setup();
    const setSelectedItems = vi.fn();
    const showToast = vi.fn();

    const doc = {
      ...EMPTY_PROJECT_STATE,
      texts: [normalizeText({ id: 't1', x: 50, y: 50, label: 'COZINHA' })],
      symbols: [
        normalizeSymbol({
          id: 'l1',
          type: 'light_ceiling',
          x: 50,
          y: 50,
          circuit: 'C1',
          power: 100,
        }),
        normalizeSymbol({
          id: 'o1',
          type: 'outlet_tue',
          x: 60,
          y: 50,
          circuit: 'C3',
          power: 1270,
        }),
      ],
    };

    render(
      <ProjectProvider initialDoc={doc}>
        <SchedulePanel setSelectedItems={setSelectedItems} showToast={showToast} />
      </ProjectProvider>
    );

    expect(screen.getByText('1370 VA')).toBeInTheDocument();
    expect(screen.getByText('10.0 A')).toBeInTheDocument();

    await user.click(screen.getByText('Ponto de Luz no Teto'));
    expect(setSelectedItems).toHaveBeenCalledWith([{ id: 'l1', kind: 'symbol' }]);
    expect(showToast).toHaveBeenCalledWith('1 item(ns) selecionado(s)');

    await user.click(screen.getByLabelText('Por cômodo'));
    expect(screen.getByText('COZINHA')).toBeInTheDocument();
  });

  it('shows empty states when the project has no circuits or materials', async () => {
    const user = userEvent.setup();

    render(
      <ProjectProvider initialDoc={{ ...EMPTY_PROJECT_STATE }}>
        <SchedulePanel setSelectedItems={vi.fn()} showToast={vi.fn()} />
      </ProjectProvider>
    );

    expect(screen.getByText('Nenhum circuito definido')).toBeInTheDocument();
    expect(screen.getByText('Nenhum material na planta')).toBeInTheDocument();

    await user.click(screen.getByLabelText('Por cômodo'));
    expect(screen.getByText('Nenhum material na planta')).toBeInTheDocument();
  });

  it('toggles and clears circuit highlighting when clicking a circuit row', async () => {
    const user = userEvent.setup();
    const onToggleHighlightCircuit = vi.fn();

    const doc = {
      ...EMPTY_PROJECT_STATE,
      symbols: [
        normalizeSymbol({ id: 'l1', type: 'light_ceiling', x: 50, y: 50, circuit: 'C1', power: 100 }),
      ],
    };

    const { rerender } = render(
      <ProjectProvider initialDoc={doc}>
        <SchedulePanel
          setSelectedItems={vi.fn()}
          highlightedCircuit={null}
          onToggleHighlightCircuit={onToggleHighlightCircuit}
          showToast={vi.fn()}
        />
      </ProjectProvider>
    );

    await user.click(screen.getByText('C1'));
    expect(onToggleHighlightCircuit).toHaveBeenCalledWith('C1');

    rerender(
      <ProjectProvider initialDoc={doc}>
        <SchedulePanel
          setSelectedItems={vi.fn()}
          highlightedCircuit="C1"
          onToggleHighlightCircuit={onToggleHighlightCircuit}
          showToast={vi.fn()}
        />
      </ProjectProvider>
    );

    await user.click(screen.getByRole('button', { name: /Limpar destaque/i }));
    expect(onToggleHighlightCircuit).toHaveBeenCalledWith(null);
  });

  it('toggles circuit voltage between 127V and 220V and updates current and breaker suggestion', async () => {
    const user = userEvent.setup();

    const doc = {
      ...EMPTY_PROJECT_STATE,
      symbols: [
        normalizeSymbol({ id: 'sh1', type: 'outlet_tue', x: 50, y: 50, circuit: 'C5', power: 5500 }),
      ],
    };

    render(
      <ProjectProvider initialDoc={doc}>
        <SchedulePanel setSelectedItems={vi.fn()} showToast={vi.fn()} />
      </ProjectProvider>
    );

    // At 127V: 5500 / 127 = 43.3 A -> 50A / 10,0mm²
    expect(screen.getByText('43.3 A')).toBeInTheDocument();
    expect(screen.getByText('50A / 10,0mm²')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Alternar tensão do circuito C5' }));

    // At 220V: 5500 / 220 = 25.0 A -> 25A / 4,0mm²
    expect(screen.getByText('25.0 A')).toBeInTheDocument();
    expect(screen.getByText('25A / 4,0mm²')).toBeInTheDocument();
  });

  it('displays plain-language NBR 5410 compliance status and actionable missing items per room', async () => {
    const user = userEvent.setup();
    const doc = {
      ...EMPTY_PROJECT_STATE,
      texts: [
        normalizeText({ id: 't1', x: 50, y: 50, label: 'BANHEIRO', area: '5,0 m²' }),
        normalizeText({ id: 't2', x: 300, y: 50, label: 'SALA', area: '12,0 m²' }),
      ],
      symbols: [
        normalizeSymbol({ id: 'l1', type: 'light_ceiling', x: 50, y: 50, circuit: 'C1', power: 100 }),
        normalizeSymbol({ id: 'o1', type: 'outlet_mid', x: 60, y: 50, circuit: 'C3', power: 600 }),
        normalizeSymbol({ id: 'l2', type: 'light_ceiling', x: 300, y: 50, circuit: 'C1', power: 100 }),
        normalizeSymbol({ id: 'o2', type: 'outlet_low', x: 310, y: 50, circuit: 'C2', power: 100 }),
        normalizeSymbol({ id: 'o3', type: 'outlet_low', x: 320, y: 50, circuit: 'C2', power: 100 }),
      ],
    };

    render(
      <ProjectProvider initialDoc={doc}>
        <SchedulePanel setSelectedItems={vi.fn()} showToast={vi.fn()} />
      </ProjectProvider>
    );

    expect(screen.getByText('Verificação NBR 5410')).toBeInTheDocument();
    expect(screen.getByText('1/2 OK')).toBeInTheDocument();
    // SALA (12m²) needs 160 VA lighting and 3 common outlets -> missing 60 VA and 1 outlet
    expect(screen.getByText('60 VA')).toBeInTheDocument();
    expect(screen.getByText(/Falta 1 tomada comum/)).toBeInTheDocument();

    // Compliant room (BANHEIRO) is collapsed by default and expands via Detalhes
    expect(screen.getByText('1 cômodo conforme')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /1 cômodo conforme/i }));
    expect(screen.getByText(/BANHEIRO/)).toBeInTheDocument();
  });

  it('toggles between active floor and whole-building consolidated schedule when multiple floors exist', async () => {
    const user = userEvent.setup();
    const groundSym = normalizeSymbol({
      id: 'l_g',
      type: 'light_ceiling',
      x: 50,
      y: 50,
      circuit: 'C1',
      power: 100,
    });
    const upperSym = normalizeSymbol({
      id: 'o_u',
      type: 'outlet_low',
      x: 80,
      y: 80,
      circuit: 'C2',
      power: 600,
    });

    const doc = {
      ...EMPTY_PROJECT_STATE,
      activeFloorId: 'f1',
      floors: [
        {
          id: 'f1',
          name: 'Térreo',
          images: [],
          walls: [],
          symbols: [groundSym],
          conduits: [],
          texts: [],
          groups: [],
        },
        {
          id: 'f2',
          name: '1º Pavimento',
          images: [],
          walls: [],
          symbols: [upperSym],
          conduits: [],
          texts: [],
          groups: [],
        },
      ],
      symbols: [groundSym],
    };

    render(
      <ProjectProvider initialDoc={doc}>
        <SchedulePanel setSelectedItems={vi.fn()} showToast={vi.fn()} />
      </ProjectProvider>
    );

    // Initially active floor (Térreo) -> 100 VA
    expect(screen.getAllByText('100 VA').length).toBeGreaterThan(0);
    expect(screen.queryByText('C2')).not.toBeInTheDocument();

    // Switch to consolidated whole building -> 700 VA (C1 + C2)
    await user.click(screen.getByRole('button', { name: 'Imóvel inteiro (2 pav.)' }));
    expect(screen.getByText('700 VA')).toBeInTheDocument();
    expect(screen.getByText('C1')).toBeInTheDocument();
    expect(screen.getByText('C2')).toBeInTheDocument();
  });

  it('opens and closes section info popovers explaining the section data', async () => {
    const user = userEvent.setup();

    render(
      <ProjectProvider initialDoc={{ ...EMPTY_PROJECT_STATE }}>
        <SchedulePanel setSelectedItems={vi.fn()} showToast={vi.fn()} />
      </ProjectProvider>
    );

    const infoBtn = screen.getByRole('button', { name: 'Informações sobre Circuitos (Quadro)' });
    await user.click(infoBtn);
    expect(screen.getByRole('dialog', { name: 'Explicação: Circuitos (Quadro)' })).toBeInTheDocument();
    expect(screen.getByText(/seletor 127 \| 220/i)).toBeInTheDocument();

    // Pressing Escape closes the popover
    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('dialog', { name: 'Explicação: Circuitos (Quadro)' })
    ).not.toBeInTheDocument();
  });

  it('lists electrical audit issues and selects offending elements on click (PF-23)', async () => {
    const user = userEvent.setup();
    const setSelectedItems = vi.fn();
    const showToast = vi.fn();

    const doc = {
      ...EMPTY_PROJECT_STATE,
      symbols: [
        normalizeSymbol({ id: 'o1', type: 'outlet_low', x: 100, y: 0, circuit: 'C2', power: 600 }),
        normalizeSymbol({ id: 'sw1', type: 'switch_simple', x: 0, y: 0, circuit: 'C1', command: 'k' }),
      ],
      conduits: [
        normalizeConduit({
          id: 'c_bad',
          x1: 0,
          y1: 0,
          x2: 100,
          y2: 0,
          cx: 50,
          cy: 0,
          circuit: 'C2',
          gauge: '1,5mm²',
          startSymbolId: 'sw1',
          endSymbolId: 'o1',
          wires: { phase: 1, neutral: 1, ground: 1, returnW: 0 },
        }),
      ],
    };

    render(
      <ProjectProvider initialDoc={doc}>
        <SchedulePanel setSelectedItems={setSelectedItems} showToast={showToast} />
      </ProjectProvider>
    );

    expect(screen.getByText('Auditoria Elétrica')).toBeInTheDocument();
    const gaugeBtn = screen.getByRole('button', { name: /Bitola abaixo do mínimo \(C2\)/i });
    await user.click(gaugeBtn);
    expect(setSelectedItems).toHaveBeenCalledWith([{ id: 'c_bad', kind: 'conduit' }]);

    const cmdBtn = screen.getByRole('button', { name: /Comando "k" sem luminária/i });
    await user.click(cmdBtn);
    expect(setSelectedItems).toHaveBeenCalledWith([{ id: 'sw1', kind: 'symbol' }]);
  });

  it('edits circuit description, breaker curve, poles, and DR protection inline (PF-24)', async () => {
    const user = userEvent.setup();
    const doc = {
      ...EMPTY_PROJECT_STATE,
      texts: [normalizeText({ id: 't1', x: 50, y: 50, label: 'BANHEIRO' })],
      symbols: [
        normalizeSymbol({ id: 'o1', type: 'outlet_mid', x: 50, y: 50, circuit: 'C2', power: 600 }),
      ],
    };

    render(
      <ProjectProvider initialDoc={doc}>
        <SchedulePanel setSelectedItems={vi.fn()} showToast={vi.fn()} />
      </ProjectProvider>
    );

    // Wet-area warning is visible before enabling DR
    expect(screen.getByText(/Circuito C2 em área molhada sem DR/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Editar circuito C2' }));
    await user.type(screen.getByLabelText('Descrição do circuito C2'), 'Tomadas Banho');
    await user.selectOptions(screen.getByLabelText('Curva do circuito C2'), 'C');
    await user.selectOptions(screen.getByLabelText('Polos do circuito C2'), '2');
    await user.click(screen.getByLabelText('Proteção DR do circuito C2'));

    expect(screen.getByText('Tomadas Banho')).toBeInTheDocument();
    expect(screen.getByText('2P-C')).toBeInTheDocument();
    expect(screen.getByText('DR')).toBeInTheDocument();
    expect(screen.queryByText(/Circuito C2 em área molhada sem DR/i)).not.toBeInTheDocument();
  });

  it('switches supply system (Mono / Bi / Tri) and updates phase balancing and main breaker (PF-25)', async () => {
    const user = userEvent.setup();
    const doc = {
      ...EMPTY_PROJECT_STATE,
      supplySystem: 'bi' as const,
      symbols: [
        normalizeSymbol({ id: 'l1', type: 'light_ceiling', x: 0, y: 0, circuit: 'C1', power: 1000 }),
        normalizeSymbol({ id: 'o1', type: 'outlet_low', x: 60, y: 0, circuit: 'C2', power: 1000 }),
      ],
    };

    render(
      <ProjectProvider initialDoc={doc}>
        <SchedulePanel setSelectedItems={vi.fn()} showToast={vi.fn()} />
      </ProjectProvider>
    );

    expect(screen.getByText('Entrada & Fases')).toBeInTheDocument();
    expect(screen.getByText('2P 32A')).toBeInTheDocument();
    expect(screen.getByText('Desequilíbrio 0%')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tri' }));
    expect(screen.getByText('3P 32A')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mono' }));
    expect(screen.getByText('1P 32A')).toBeInTheDocument();
    expect(screen.queryByText(/Balanceamento de fases/i)).not.toBeInTheDocument();
  });

  it('displays zero-VA load circuits with a hint to fill in point power', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      symbols: [
        normalizeSymbol({ id: 'ac1', type: 'ac_point', x: 10, y: 10, circuit: 'C4', power: 0 }),
      ],
    };

    render(
      <ProjectProvider initialDoc={doc}>
        <SchedulePanel setSelectedItems={vi.fn()} showToast={vi.fn()} />
      </ProjectProvider>
    );

    expect(screen.getByText('C4')).toBeInTheDocument();
    expect(
      screen.getByText('Defina a potência (VA) dos pontos para dimensionar corrente e disjuntor')
    ).toBeInTheDocument();
  });
});
