import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { UNASSIGNED_ROOM } from '../../constants/editor';
import { useProject } from '../../context/ProjectContext';
import type {
  BreakerCurve,
  BreakerPoles,
  CircuitMeta,
  CircuitPhaseAssignment,
  SelectionRef,
  SupplySystem,
} from '../../types/project';
import { getActiveFloorId, getProjectFloors } from '../../utils/floors';
import {
  computeScheduleAndBom,
  formatConduitSpecLabel,
  getAllowedPhasesForSystem,
  getBomItemLabel,
  getSymbolRoomName,
  type ScheduleScope,
} from '../../utils/schedule';
import { GripIcon, InfoIcon } from '../common/Icons';
import { Modal } from '../common/Modal';

interface DragPayload {
  label: string;
  fromRoom: string;
}

interface SectionHeaderProps {
  title: string;
  infoLines: string[];
  subtitle?: string;
  right?: ReactNode;
}

function SectionHeader({ title, infoLines, subtitle, right }: SectionHeaderProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: Event) => {
      const target = e.target as Node | null;
      if (containerRef.current && target && containerRef.current.contains(target)) return;
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', handleOutside, true);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('pointerdown', handleOutside, true);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative px-3.5 space-y-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-900 dark:text-slate-100 border-l-2 border-[#EA580C] pl-2 leading-none py-0.5 truncate">
            {title}
          </h2>
          <button
            type="button"
            aria-label={`Informações sobre ${title}`}
            aria-expanded={open}
            title={`Sobre ${title}`}
            onClick={() => setOpen((v) => !v)}
            className={`p-0.5 rounded-md shrink-0 transition ${
              open
                ? 'text-[#C2410C] dark:text-[#FB923C] bg-[#EA580C]/10'
                : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <InfoIcon className="w-3.5 h-3.5" />
          </button>
        </div>
        {right && <div className="shrink-0">{right}</div>}
      </div>

      {subtitle && (
        <p className="text-[10px] text-slate-400 dark:text-slate-500 pl-2.5">{subtitle}</p>
      )}

      {open && (
        <div
          role="dialog"
          aria-label={`Explicação: ${title}`}
          className="absolute left-3.5 right-3.5 top-full mt-1.5 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg z-40 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed space-y-1.5 font-normal normal-case tracking-normal"
        >
          <p className="font-semibold text-slate-900 dark:text-slate-100">{title}</p>
          {infoLines.map((line, idx) => (
            <p key={idx}>{line}</p>
          ))}
        </div>
      )}
    </div>
  );
}

function SectionDivider() {
  return (
    <div
      aria-hidden="true"
      className="h-2 bg-slate-100 dark:bg-slate-950 border-y border-slate-200/90 dark:border-slate-800"
    />
  );
}

interface SchedulePanelProps {
  setSelectedItems: (items: SelectionRef[]) => void;
  highlightedCircuit?: string | null;
  onToggleHighlightCircuit?: (circuit: string | null) => void;
  onOpenSingleLine?: () => void;
  onOpenBudget?: () => void;
  showToast: (msg: string) => void;
}

export function SchedulePanel({
  setSelectedItems,
  highlightedCircuit = null,
  onToggleHighlightCircuit,
  onOpenSingleLine,
  onOpenBudget,
  showToast,
}: SchedulePanelProps) {
  const { doc, commit } = useProject();
  const [dragPayload, setDragPayload] = useState<DragPayload | null>(null);
  const [scope, setScope] = useState<ScheduleScope>('active');
  const [showCompliantRooms, setShowCompliantRooms] = useState(false);
  const [editingCircuit, setEditingCircuit] = useState<string | null>(null);

  const floors = useMemo(() => getProjectFloors(doc), [doc]);
  const activeFloorId = getActiveFloorId(doc);
  const activeFloorName = floors.find((f) => f.id === activeFloorId)?.name || 'Térreo';
  const effectiveScope: ScheduleScope = floors.length > 1 ? scope : 'active';

  const schedule = useMemo(
    () => computeScheduleAndBom(doc, effectiveScope),
    [doc, effectiveScope]
  );

  const circuitKeys = Object.keys(schedule.circuits).sort();
  const bomEntries = Object.entries(schedule.bom);

  const toggleCircuitVoltage = (circuitKey: string, currentVoltage: 127 | 220) => {
    const nextVoltage = currentVoltage === 127 ? 220 : 127;
    commit((d) => ({
      ...d,
      circuitVoltages: {
        ...(d.circuitVoltages || {}),
        [circuitKey]: nextVoltage,
      },
    }));
  };

  const updateCircuitMeta = (circuitKey: string, patch: Partial<CircuitMeta>) => {
    commit((d) => ({
      ...d,
      circuitMeta: {
        ...(d.circuitMeta || {}),
        [circuitKey]: {
          ...(d.circuitMeta?.[circuitKey] || {}),
          ...patch,
        },
      },
    }));
  };

  const visibleRooms = Object.keys(schedule.bomByRoomMap).filter(
    (r) => Object.keys(schedule.bomByRoomMap[r]).length > 0 || r !== UNASSIGNED_ROOM
  );

  const handleRoomDrop = (targetRoom: string) => {
    if (!dragPayload || dragPayload.fromRoom === targetRoom) return;
    commit((d) => ({
      ...d,
      symbols: d.symbols.map((s) =>
        getBomItemLabel(s) === dragPayload.label && getSymbolRoomName(s, d.texts) === dragPayload.fromRoom
          ? { ...s, customRoom: targetRoom === UNASSIGNED_ROOM ? '' : targetRoom }
          : s
      ),
    }));
    showToast(`Item(ns) movido(s) para ${targetRoom}`);
    setDragPayload(null);
  };

  const pendingRooms = schedule.roomCompliance.filter((r) => !r.isCompliant);
  const compliantRooms = schedule.roomCompliance.filter((r) => r.isCompliant);

  return (
    <div className="pb-4">
      {/* Scope Switcher (only when multiple floors exist) */}
      {floors.length > 1 && (
        <>
          <div className="px-3.5 py-2.5">
            <div
              role="group"
              aria-label="Escopo do quadro de cargas"
              className="grid grid-cols-2 gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <button
                type="button"
                onClick={() => setScope('active')}
                className={`py-1 px-2 rounded-md text-[11px] font-semibold truncate transition ${
                  effectiveScope === 'active'
                    ? 'bg-white dark:bg-slate-900 shadow-xs text-[#C2410C] dark:text-[#FB923C]'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {activeFloorName}
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`py-1 px-2 rounded-md text-[11px] font-semibold truncate transition ${
                  effectiveScope === 'all'
                    ? 'bg-white dark:bg-slate-900 shadow-xs text-[#C2410C] dark:text-[#FB923C]'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Imóvel inteiro ({floors.length} pav.)
              </button>
            </div>
          </div>
          <SectionDivider />
        </>
      )}

      {/* 1. Electrical Summary */}
      <section className="py-4 space-y-2.5">
        <SectionHeader
          title="Resumo Elétrico"
          infoLines={[
            `Potência instalada: ${schedule.totalVA} VA aparente / ${schedule.totalWatts} W ativa (FP NBR 5410: 1,0 iluminação/TUE, 0,85 AC/motor, 0,80 TUG).`,
            `Eletrodutos: ${schedule.conduitHorizontalMeters.toFixed(1).replace('.', ',')} m horizontais + ${schedule.conduitVerticalMeters.toFixed(1).replace('.', ',')} m de descidas/subidas (pé-direito ${schedule.ceilingHeightMeters.toFixed(2).replace('.', ',')} m)${schedule.cableMarginPercent > 0 ? ` + ${schedule.cableMarginPercent}% margem técnica` : ''}.`,
          ]}
          right={
            <div className="text-right leading-tight">
              <div className="font-mono text-xs font-bold tabular-nums text-[#C2410C] dark:text-[#FB923C]">
                {schedule.totalVA} VA
              </div>
              <div className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                {schedule.totalWatts} W
              </div>
            </div>
          }
        />
        <div className="px-3.5 grid grid-cols-3 pt-1 text-center divide-x divide-slate-200 dark:divide-slate-800">
          <div className="px-1.5 py-0.5">
            <div className="font-mono font-bold text-sm tabular-nums text-slate-900 dark:text-slate-100">
              {schedule.lights}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">Iluminação</div>
          </div>
          <div className="px-1.5 py-0.5">
            <div className="font-mono font-bold text-sm tabular-nums text-slate-900 dark:text-slate-100">
              {schedule.outlets}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">Tomadas</div>
          </div>
          <div className="px-1.5 py-0.5">
            <div className="font-mono font-bold text-sm tabular-nums text-slate-900 dark:text-slate-100">
              {schedule.conduitMeters.toFixed(1)}m
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">Eletrodutos</div>
          </div>
        </div>
      </section>

      {circuitKeys.length > 0 && (
        <>
          <SectionDivider />
          {/* 1b. Main Supply & Phase Balancing */}
          <section className="py-4 space-y-2.5">
            <SectionHeader
              title="Entrada & Fases"
              subtitle={`Fd ${Math.round(schedule.mainSupply.demandFactor * 100)}%${schedule.mainSupply.isAutoDemandFactor ? ' (auto)' : ''} | Demanda ${schedule.mainSupply.demandedVA} VA`}
              infoLines={[
                'Aplica o fator de demanda residencial sobre a carga instalada para estimar a corrente de projeto, o disjuntor geral e a bitola do ramal de entrada.',
                'Em sistemas Bifásico e Trifásico, distribui automaticamente os circuitos entre as fases R, S e T (ou use a fase manual em cada circuito) monitorando o desequilíbrio.',
              ]}
              right={
                <div
                  role="group"
                  aria-label="Tipo de fornecimento"
                  className="inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {(
                    [
                      ['mono', 'Mono'],
                      ['bi', 'Bi'],
                      ['tri', 'Tri'],
                    ] as Array<[SupplySystem, string]>
                  ).map(([sys, label]) => {
                    const active = schedule.mainSupply.supplySystem === sys;
                    return (
                      <button
                        key={sys}
                        type="button"
                        aria-pressed={active}
                        onClick={() => commit((d) => ({ ...d, supplySystem: sys }))}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold leading-none transition ${
                          active
                            ? 'bg-white dark:bg-slate-900 text-[#C2410C] dark:text-[#FB923C] shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              }
            />

            <div className="px-3.5 grid grid-cols-3 pt-0.5 text-center divide-x divide-slate-200 dark:divide-slate-800">
              <div className="px-1 py-0.5">
                <div className="font-mono font-bold text-xs tabular-nums text-slate-900 dark:text-slate-100">
                  {schedule.mainSupply.designCurrentAmps.toFixed(1)} A
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">I Projeto</div>
              </div>
              <div className="px-1 py-0.5">
                <div className="font-mono font-bold text-xs tabular-nums text-[#C2410C] dark:text-[#FB923C]">
                  {schedule.mainSupply.mainBreakerPoles}P {schedule.mainSupply.mainBreakerAmps}A
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Geral mín.</div>
              </div>
              <div className="px-1 py-0.5">
                <div className="font-mono font-bold text-xs tabular-nums text-slate-900 dark:text-slate-100">
                  {schedule.mainSupply.feederGauge}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Ramal</div>
              </div>
            </div>

            {schedule.mainSupply.phases.length > 1 && (
              <div className="px-3.5 pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-semibold text-slate-500 dark:text-slate-400">
                    Balanceamento de fases
                  </span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      schedule.mainSupply.imbalancePercent > 20
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Desequilíbrio {schedule.mainSupply.imbalancePercent}%
                  </span>
                </div>
                <div className="space-y-1">
                  {(() => {
                    const maxVa = Math.max(1, ...schedule.mainSupply.phases.map((p) => p.va));
                    return schedule.mainSupply.phases.map((ph) => {
                      const pct = Math.round((ph.va / maxVa) * 100);
                      return (
                        <div key={ph.phase} className="flex items-center gap-2 text-[10px] font-mono tabular-nums">
                          <span className="w-3 font-bold text-slate-700 dark:text-slate-200">
                            {ph.phase}
                          </span>
                          <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-[#EA580C]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-16 text-right text-slate-600 dark:text-slate-300">
                            {ph.va} VA
                          </span>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            )}

            {onOpenSingleLine && (
              <div className="px-3.5 pt-2">
                <button
                  type="button"
                  onClick={onOpenSingleLine}
                  className="w-full py-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#EA580C] hover:text-[#C2410C] dark:hover:text-[#FB923C] text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition"
                >
                  Ver Diagrama Unifilar (QDC)
                </button>
              </div>
            )}
          </section>
        </>
      )}

      <SectionDivider />

      {/* 2. Circuits Table */}
      <section className="py-4 space-y-2.5">
        <SectionHeader
          title="Circuitos (Quadro)"
          subtitle="Disjuntor e bitola mínimos calculados (NBR 5410)"
          infoLines={[
            'Agrupa os pontos por código de circuito (C1, C2...). Clique em uma linha para destacar o circuito na planta.',
            'Use o seletor 127 | 220 para alternar a tensão de cada circuito e recalcular a corrente (I = P / V).',
            'A coluna "I / Mín." mostra o disjuntor e a bitola mínimos calculados pela NBR 5410 — independente da bitola editada nos eletrodutos.',
          ]}
          right={
            highlightedCircuit && onToggleHighlightCircuit ? (
              <button
                type="button"
                aria-label={`Limpar destaque (${highlightedCircuit})`}
                onClick={() => onToggleHighlightCircuit(null)}
                className="text-[11px] font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline"
              >
                Limpar ({highlightedCircuit})
              </button>
            ) : undefined
          }
        />

        {circuitKeys.length === 0 ? (
          <div className="px-3.5 py-3 text-center">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Nenhum circuito definido
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
              Insira luminárias ou tomadas com circuito para calcular a demanda.
            </p>
          </div>
        ) : (
          <table className="w-full text-left text-[11px] border-t border-slate-200 dark:border-slate-800">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-1.5 pl-3.5 pr-1">Circ.</th>
                <th className="py-1.5 px-1 text-center">Tensão (V)</th>
                <th className="py-1.5 px-1 text-right">Potência</th>
                <th className="py-1.5 pl-1 pr-3.5 text-right" title="Corrente e mínimo calculado (disjuntor / cabo)">
                  I / Mín.
                </th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {circuitKeys.map((circuitKey, idx) => {
                const circuit = schedule.circuits[circuitKey];
                const isHighlighted = highlightedCircuit === circuitKey;
                const is220 = circuit.voltage === 220;
                const hasWarning = Boolean(circuit.overloadWarning);
                const hasZeroPower = circuit.va === 0;
                const hasSubRow = hasWarning || hasZeroPower;
                const rowBg = isHighlighted
                  ? 'bg-[#FFF7ED] dark:bg-[#EA580C]/15'
                  : hasWarning
                    ? 'bg-amber-50/40 dark:bg-amber-950/15 hover:bg-amber-50/70 dark:hover:bg-amber-950/25'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/50';
                const rowBorder = idx > 0 ? 'border-t border-slate-200/80 dark:border-slate-800' : '';
                const warningAccent = hasWarning ? 'border-l-2 border-l-amber-500' : '';

                return (
                  <Fragment key={circuitKey}>
                    <tr
                      role="button"
                      tabIndex={0}
                      aria-pressed={isHighlighted}
                      title="Clique para destacar este circuito na planta"
                      onClick={() =>
                        onToggleHighlightCircuit?.(isHighlighted ? null : circuitKey)
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onToggleHighlightCircuit?.(isHighlighted ? null : circuitKey);
                        }
                      }}
                      className={`cursor-pointer transition ${rowBorder} ${warningAccent} ${rowBg}`}
                    >
                      <td className={`${hasSubRow ? 'pt-2 pb-1' : 'py-2'} pl-3.5 pr-1`}>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-[#C2410C] dark:text-[#FB923C]">
                            {circuitKey}
                          </span>
                          <button
                            type="button"
                            aria-label={`Editar circuito ${circuitKey}`}
                            title={`Editar circuito ${circuitKey}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingCircuit(circuitKey);
                            }}
                            className="inline-flex items-center justify-center p-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-[#EA580C] hover:text-[#C2410C] dark:hover:text-[#FB923C] transition"
                          >
                            <svg
                              width="11"
                              height="11"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M12 20h9" />
                              <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
                            </svg>
                          </button>
                        </div>
                        {circuit.description && (
                          <div className="font-sans text-[10px] text-slate-600 dark:text-slate-300 truncate max-w-[92px]">
                            {circuit.description}
                          </div>
                        )}
                        <div className="text-[10px] text-slate-400 dark:text-slate-500 flex items-center gap-1 flex-wrap">
                          <span>
                            {circuit.points} pt{circuit.points === 1 ? '' : 's'}
                          </span>
                          <span>
                            {circuit.poles}P-{circuit.curve}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {circuit.phase}
                          </span>
                          {circuit.drProtected && (
                            <span className="font-sans font-semibold text-emerald-700 dark:text-emerald-400">
                              DR
                            </span>
                          )}
                        </div>
                      </td>
                      <td className={`${hasSubRow ? 'pt-2 pb-1' : 'py-2'} px-1 text-center`}>
                        <button
                          type="button"
                          aria-label={`Alternar tensão do circuito ${circuitKey}`}
                          title={`Alternar tensão do circuito ${circuitKey} (atual: ${circuit.voltage}V)`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCircuitVoltage(circuitKey, circuit.voltage);
                          }}
                          className="inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#EA580C]/60 transition"
                        >
                          <span
                            className={`px-1 py-0.5 rounded text-[9.5px] leading-none transition ${
                              !is220
                                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold shadow-xs'
                                : 'text-slate-400 dark:text-slate-500 font-medium'
                            }`}
                          >
                            127
                          </span>
                          <span
                            className={`px-1 py-0.5 rounded text-[9.5px] leading-none transition ${
                              is220
                                ? 'bg-white dark:bg-slate-900 text-[#C2410C] dark:text-[#FB923C] font-bold shadow-xs'
                                : 'text-slate-400 dark:text-slate-500 font-medium'
                            }`}
                          >
                            220
                          </span>
                        </button>
                      </td>
                      <td className={`${hasSubRow ? 'pt-2 pb-1' : 'py-2'} px-1 text-right text-slate-800 dark:text-slate-200`}>
                        {circuit.va} VA
                      </td>
                      <td className={`${hasSubRow ? 'pt-2 pb-1' : 'py-2'} pl-1 pr-3.5 text-right`}>
                        <div
                          className={
                            hasWarning
                              ? 'font-semibold text-amber-700 dark:text-amber-400'
                              : 'text-slate-800 dark:text-slate-200'
                          }
                        >
                          {circuit.currentAmps.toFixed(1)} A
                        </div>
                        <div className="text-[10px] text-slate-400 dark:text-slate-500">
                          {circuit.suggestedBreakerAmps}A / {circuit.suggestedGauge}
                        </div>
                        {(circuit.voltageDropExceedsLimit || circuit.groupingFactor < 1) && (
                          <div className="text-[9.5px] font-mono tabular-nums text-amber-700 dark:text-amber-400">
                            {circuit.voltageDropExceedsLimit && (
                              <span>ΔV {circuit.voltageDropPercent.toFixed(1)}%</span>
                            )}
                            {circuit.voltageDropExceedsLimit && circuit.groupingFactor < 1 && ' | '}
                            {circuit.groupingFactor < 1 && (
                              <span>fg {circuit.groupingFactor.toFixed(2)}</span>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                    {hasWarning && (
                      <tr className={`${warningAccent} ${rowBg}`}>
                        <td
                          colSpan={4}
                          className="pl-3.5 pr-3.5 pb-2 pt-0 font-sans text-[10px] text-amber-700 dark:text-amber-400 leading-snug"
                        >
                          {circuit.overloadWarning}
                        </td>
                      </tr>
                    )}
                    {!hasWarning && hasZeroPower && (
                      <tr className={rowBg}>
                        <td
                          colSpan={4}
                          className="pl-3.5 pr-3.5 pb-2 pt-0 font-sans text-[10px] text-slate-400 dark:text-slate-500 leading-snug"
                        >
                          Defina a potência (VA) dos pontos para dimensionar corrente e disjuntor
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {/* 3. Estimated Cabling & Conduits */}
      {(schedule.cables.length > 0 || schedule.conduitBreakdown.length > 0) && (
        <>
          <SectionDivider />
          <section className="py-4 space-y-2.5">
            <SectionHeader
              title="Cabeamento Estimado"
              subtitle={`Inclui descidas (${schedule.ceilingHeightMeters.toFixed(1).replace('.', ',')}m)${schedule.cableMarginPercent > 0 ? ` + ${schedule.cableMarginPercent}% margem` : ''}`}
              infoLines={[
                'Multiplica o comprimento efetivo de cada eletroduto (horizontal + descidas/subidas verticais + margem técnica) pela quantidade de condutores configurados nele.',
                `Detalhamento atual: ${schedule.conduitHorizontalMeters.toFixed(1).replace('.', ',')} m horizontais + ${schedule.conduitVerticalMeters.toFixed(1).replace('.', ',')} m verticais${schedule.cableMarginPercent > 0 ? ` + ${schedule.cableMarginPercent}% folga` : ''}. Ajuste pé-direito e margem em Configurações.`,
                'Colunas: F = Fase, N = Neutro, T = Terra, R = Retorno (em metros). Os eletrodutos abaixo são agrupados por tipo e diâmetro nominal (NBR 5410: ocupação máx. 40% para 3+ fios).',
              ]}
            />
            {schedule.cables.length > 0 && (
              <table className="w-full text-left text-[11px] border-t border-slate-200 dark:border-slate-800">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-1.5 pl-3.5 pr-1">Bitola</th>
                    <th className="py-1.5 px-1 text-right" title="Fase">F</th>
                    <th className="py-1.5 px-1 text-right" title="Neutro">N</th>
                    <th className="py-1.5 px-1 text-right" title="Terra">T</th>
                    <th className="py-1.5 px-1 text-right" title="Retorno">R</th>
                    <th className="py-1.5 pl-1 pr-3.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 font-mono tabular-nums">
                  {schedule.cables.map((cable) => (
                    <tr key={cable.gauge}>
                      <td className="py-1.5 pl-3.5 pr-1 font-bold text-[#C2410C] dark:text-[#FB923C]">
                        {cable.gauge}
                      </td>
                      <td className="py-1.5 px-1 text-right text-slate-600 dark:text-slate-300">
                        {cable.phaseMeters.toFixed(1)}
                      </td>
                      <td className="py-1.5 px-1 text-right text-slate-600 dark:text-slate-300">
                        {cable.neutralMeters.toFixed(1)}
                      </td>
                      <td className="py-1.5 px-1 text-right text-slate-600 dark:text-slate-300">
                        {cable.groundMeters.toFixed(1)}
                      </td>
                      <td className="py-1.5 px-1 text-right text-slate-600 dark:text-slate-300">
                        {cable.returnMeters.toFixed(1)}
                      </td>
                      <td className="py-1.5 pl-1 pr-3.5 text-right font-semibold text-slate-900 dark:text-slate-100">
                        {cable.totalMeters.toFixed(1)}m
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {schedule.conduitBreakdown.length > 0 && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2">
                <div className="px-3.5 pb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  <span>Eletrodutos por tipo / Ø</span>
                  {schedule.overfilledConduitIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (effectiveScope !== 'active') return;
                        setSelectedItems(
                          schedule.overfilledConduitIds.map((id) => ({ id, kind: 'conduit' }))
                        );
                        showToast(
                          `${schedule.overfilledConduitIds.length} eletroduto(s) acima da ocupação NBR 5410`
                        );
                      }}
                      className="normal-case tracking-normal font-semibold text-amber-700 dark:text-amber-400 hover:underline"
                    >
                      {schedule.overfilledConduitIds.length} acima de 40%
                    </button>
                  )}
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800/80 text-[11px]">
                  {schedule.conduitBreakdown.map((entry) => (
                    <li
                      key={`${entry.material}_${entry.diameterMm}`}
                      className="px-3.5 py-1.5 flex items-center justify-between gap-2"
                    >
                      <span className="text-slate-700 dark:text-slate-200 truncate">
                        {formatConduitSpecLabel(entry.material, entry.diameterMm)}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                        {entry.meters.toFixed(1).replace('.', ',')} m
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </>
      )}

      {/* 4. Electrical Audit */}
      {(schedule.auditIssues.length > 0 || schedule.lights > 0 || schedule.outlets > 0) && (
        <>
          <SectionDivider />
          <section className="py-4 space-y-2.5">
            <SectionHeader
              title="Auditoria Elétrica"
              infoLines={[
                'Verifica automaticamente inconsistências no projeto: comandos de interruptor sem luminária (ou vice-versa), eletrodutos com bitola menor que o mínimo do circuito, taxa de ocupação acima da NBR 5410 e pontos sem eletroduto.',
                'Clique em qualquer item para selecionar os elementos afetados na planta.',
              ]}
              right={
                <span
                  className={`font-mono text-[11px] font-semibold tabular-nums ${
                    schedule.auditIssues.some((i) => i.severity === 'error')
                      ? 'text-rose-600 dark:text-rose-400'
                      : schedule.auditIssues.length > 0
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {schedule.auditIssues.length === 0
                    ? 'Sem alertas'
                    : `${schedule.auditIssues.length} ${schedule.auditIssues.length === 1 ? 'alerta' : 'alertas'}`}
                </span>
              }
            />

            {schedule.auditIssues.length === 0 ? (
              <p className="px-3.5 text-[11px] text-slate-500 dark:text-slate-400">
                Nenhuma inconsistência detectada entre comandos, bitolas e conexões.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200/80 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 text-[11px]">
                {schedule.auditIssues.map((issue) => (
                  <li key={issue.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (effectiveScope !== 'active') {
                          showToast('Selecione o pavimento específico para destacar os elementos');
                          return;
                        }
                        setSelectedItems(issue.targets);
                        showToast(`${issue.targets.length} elemento(s) selecionado(s)`);
                      }}
                      className={`w-full text-left px-3.5 py-2 transition hover:bg-slate-50 dark:hover:bg-slate-800/50 border-l-2 ${
                        issue.severity === 'error'
                          ? 'border-l-rose-500'
                          : 'border-l-amber-500'
                      }`}
                    >
                      <div
                        className={`font-semibold leading-snug ${
                          issue.severity === 'error'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {issue.title}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {issue.detail}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {/* 5. NBR 5410 Room Compliance */}
      {schedule.roomCompliance.length > 0 && (
        <>
          <SectionDivider />
          <section className="py-4 space-y-2.5">
            <SectionHeader
              title="Verificação NBR 5410"
              infoLines={[
                'Compara os pontos instalados em cada cômodo com os mínimos da NBR 5410 a partir da área (m²) informada no rótulo do ambiente.',
                'Iluminação: mínimo de 100 VA nos primeiros 6 m² + 60 VA a cada 4 m² inteiros excedentes.',
                'Tomadas comuns (TUG): calculadas pelo perímetro estimado e tipo do ambiente (cozinhas/serviço exigem mais pontos que áreas secas).',
              ]}
              right={
                <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                  {compliantRooms.length}/{schedule.roomCompliance.length} OK
                </span>
              }
            />

            {pendingRooms.length > 0 && (
              <ul className="divide-y divide-slate-200/80 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 text-[11px]">
                {pendingRooms.map((entry) => {
                  const missingVA = Math.max(0, entry.requiredLightingVA - entry.installedLightingVA);
                  const missingOutlets = Math.max(0, entry.requiredTugCount - entry.installedTugCount);

                  return (
                    <li key={entry.room} className="px-3.5 py-2 space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {entry.room}
                        </span>
                        <span className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                          {entry.areaM2.toFixed(1).replace('.', ',')} m² | P={entry.perimeterMeters.toFixed(1).replace('.', ',')}m
                        </span>
                      </div>
                      <ul className="space-y-0.5 text-[11px] text-amber-700 dark:text-amber-400 leading-snug">
                        {!entry.lightingOk && (
                          <li>
                            Faltam{' '}
                            <span className="font-mono font-semibold tabular-nums">
                              {missingVA} VA
                            </span>{' '}
                            de iluminação{' '}
                            <span className="text-slate-500 dark:text-slate-400 font-mono text-[10px]">
                              ({entry.installedLightingVA} de {entry.requiredLightingVA} VA mín.)
                            </span>
                          </li>
                        )}
                        {!entry.tugOk && (
                          <li>
                            {missingOutlets === 1
                              ? 'Falta 1 tomada comum'
                              : `Faltam ${missingOutlets} tomadas comuns`}{' '}
                            <span className="text-slate-500 dark:text-slate-400 font-mono text-[10px]">
                              ({entry.installedTugCount} de {entry.requiredTugCount} mín.)
                            </span>
                          </li>
                        )}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            )}

            {compliantRooms.length > 0 && (
              <div className="px-3.5">
                <button
                  type="button"
                  onClick={() => setShowCompliantRooms((v) => !v)}
                  className="w-full py-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition"
                >
                  <span>
                    {pendingRooms.length === 0
                      ? `Todos os ${compliantRooms.length} cômodos dentro dos mínimos`
                      : `${compliantRooms.length} ${compliantRooms.length === 1 ? 'cômodo conforme' : 'cômodos conformes'}`}
                  </span>
                  <span className="text-[10px] font-semibold text-[#C2410C] dark:text-[#FB923C]">
                    {showCompliantRooms ? 'Ocultar' : 'Detalhes'}
                  </span>
                </button>

                {showCompliantRooms && (
                  <ul className="mt-1 divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                    {compliantRooms.map((entry) => (
                      <li key={entry.room} className="py-1.5 flex items-baseline justify-between gap-2">
                        <span className="text-slate-700 dark:text-slate-200 truncate">
                          {entry.room}{' '}
                          <span className="font-mono text-[10px] text-slate-400">
                            ({entry.areaM2.toFixed(1).replace('.', ',')} m²)
                          </span>
                        </span>
                        <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                          {entry.installedLightingVA} VA | {entry.installedTugCount} tom.
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        </>
      )}

      <SectionDivider />

      {/* 5. Bill of Materials */}
      <section className="py-4 space-y-2.5">
        <SectionHeader
          title="Lista de Materiais"
          infoLines={[
            'Quantifica todos os componentes elétricos NBR inseridos na planta.',
            'Clique em um item para selecionar todos os símbolos correspondentes no desenho.',
            'Ative "Por cômodo" para agrupar por ambiente e arrastar itens entre cômodos.',
          ]}
          right={
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={Boolean(doc.bomByRoom)}
                onChange={(e) => commit((d) => ({ ...d, bomByRoom: e.target.checked }))}
                className="rounded accent-[#EA580C]"
              />
              <span>Por cômodo</span>
            </label>
          }
        />

        {doc.bomByRoom ? (
          visibleRooms.length === 0 ? (
            <div className="px-3.5 py-3 text-center">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Nenhum material na planta
              </p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                Adicione símbolos NBR e cômodos para gerar a lista por ambiente.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 text-xs">
              {visibleRooms.map((room) => {
                const roomItems = Object.entries(schedule.bomByRoomMap[room]);
                const isDropTarget =
                  effectiveScope === 'active' &&
                  dragPayload !== null &&
                  dragPayload.fromRoom !== room;

                return (
                  <div
                    key={room}
                    onDragOver={(e) => {
                      if (effectiveScope === 'active') e.preventDefault();
                    }}
                    onDrop={(e) => {
                      if (effectiveScope !== 'active') return;
                      e.preventDefault();
                      handleRoomDrop(room);
                    }}
                    className={`transition ${
                      isDropTarget ? 'bg-[#FFF7ED]/70 dark:bg-[#EA580C]/10' : ''
                    }`}
                  >
                    <div className="px-3.5 py-1.5 bg-slate-50 dark:bg-slate-800/50 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
                      <span className="truncate">{room}</span>
                      {isDropTarget && (
                        <span className="text-[10px] font-semibold normal-case text-[#C2410C] dark:text-[#FB923C] shrink-0">
                          soltar aqui
                        </span>
                      )}
                    </div>
                    {roomItems.length === 0 ? (
                      <p className="px-3.5 py-2 text-[11px] text-slate-400 dark:text-slate-500">
                        Nenhum item elétrico neste cômodo
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {roomItems.map(([name, qty]) => (
                          <li
                            key={name}
                            draggable={effectiveScope === 'active'}
                            onDragStart={() =>
                              effectiveScope === 'active' &&
                              setDragPayload({ label: name, fromRoom: room })
                            }
                            onDragEnd={() => setDragPayload(null)}
                            onClick={() => {
                              if (effectiveScope !== 'active') return;
                              const matched: SelectionRef[] = doc.symbols
                                .filter((s) => getBomItemLabel(s) === name && getSymbolRoomName(s, doc.texts) === room)
                                .map((s) => ({ id: s.id, kind: 'symbol' }));
                              setSelectedItems(matched);
                              showToast(`${matched.length} item(ns) selecionado(s)`);
                            }}
                            className="group flex items-center justify-between gap-2 py-1.5 px-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition"
                          >
                            {effectiveScope === 'active' && (
                              <span className="text-slate-300 dark:text-slate-600 group-hover:text-slate-500 dark:group-hover:text-slate-400 cursor-grab shrink-0">
                                <GripIcon />
                              </span>
                            )}
                            <span className="flex-1 leading-snug text-slate-700 dark:text-slate-200">
                              {name}
                            </span>
                            <span className="font-mono font-bold tabular-nums text-[#C2410C] dark:text-[#FB923C] shrink-0">
                              {qty}x
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : bomEntries.length === 0 ? (
          <div className="px-3.5 py-3 text-center">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Nenhum material na planta
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
              Insira símbolos do catálogo à esquerda para preencher a lista.
            </p>
          </div>
        ) : (
          <ul className="border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
            {bomEntries.map(([name, qty]) => (
              <li
                key={name}
                onClick={() => {
                  const matched: SelectionRef[] = doc.symbols
                    .filter((s) => getBomItemLabel(s) === name)
                    .map((s) => ({ id: s.id, kind: 'symbol' }));
                  setSelectedItems(matched);
                  showToast(`${matched.length} item(ns) selecionado(s)`);
                }}
                className="flex items-center justify-between py-1.5 px-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition"
              >
                <span className="pr-2 leading-snug text-slate-700 dark:text-slate-200">{name}</span>
                <span className="font-mono font-bold tabular-nums text-[#C2410C] dark:text-[#FB923C] shrink-0">
                  {qty}x
                </span>
              </li>
            ))}
          </ul>
        )}

        {onOpenBudget && bomEntries.length > 0 && (
          <div className="px-3.5 pt-2">
            <button
              type="button"
              onClick={onOpenBudget}
              className="w-full py-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#EA580C] hover:text-[#C2410C] dark:hover:text-[#FB923C] text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition"
            >
              Orçamento & Lista Comercial (R$)
            </button>
          </div>
        )}
      </section>

      {(() => {
        const activeCircuitKey =
          editingCircuit && schedule.circuits[editingCircuit] ? editingCircuit : null;
        const activeCircuit = activeCircuitKey ? schedule.circuits[activeCircuitKey] : null;
        return (
          <Modal
            open={Boolean(activeCircuitKey && activeCircuit)}
            onClose={() => setEditingCircuit(null)}
            title={activeCircuitKey ? `Configurar Circuito ${activeCircuitKey}` : 'Configurar Circuito'}
            maxWidthClass="max-w-md"
            footer={
              <button
                type="button"
                onClick={() => setEditingCircuit(null)}
                className="px-4 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold transition"
              >
                Concluir
              </button>
            }
          >
            {activeCircuitKey && activeCircuit && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 text-center divide-x divide-slate-200 dark:divide-slate-800 pb-3 border-b border-slate-200 dark:border-slate-800 font-mono tabular-nums">
                  <div className="px-2">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {activeCircuit.va} VA
                    </div>
                    <div className="font-sans text-[10px] text-slate-500">
                      {activeCircuit.points} {activeCircuit.points === 1 ? 'ponto' : 'pontos'}
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {activeCircuit.currentAmps.toFixed(1)} A
                    </div>
                    <div className="font-sans text-[10px] text-slate-500">
                      {activeCircuit.voltage} V
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-xs font-bold text-[#C2410C] dark:text-[#FB923C]">
                      {activeCircuit.suggestedBreakerAmps}A / {activeCircuit.suggestedGauge}
                    </div>
                    <div className="font-sans text-[10px] text-slate-500">Mín. NBR 5410</div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={`circuit-desc-${activeCircuitKey}`}
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Descrição do circuito {activeCircuitKey}
                  </label>
                  <input
                    id={`circuit-desc-${activeCircuitKey}`}
                    type="text"
                    placeholder="Ex.: Iluminação Social, Tomadas Cozinha, Chuveiro..."
                    value={doc.circuitMeta?.[activeCircuitKey]?.description ?? ''}
                    onChange={(e) =>
                      updateCircuitMeta(activeCircuitKey, { description: e.target.value })
                    }
                    className="w-full px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C]"
                  />
                </div>

                <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <div className="space-y-1">
                    <label
                      htmlFor={`circuit-curve-${activeCircuitKey}`}
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Curva do disjuntor
                    </label>
                    <select
                      id={`circuit-curve-${activeCircuitKey}`}
                      aria-label={`Curva do circuito ${activeCircuitKey}`}
                      value={activeCircuit.curve}
                      onChange={(e) =>
                        updateCircuitMeta(activeCircuitKey, {
                          curve: e.target.value as BreakerCurve,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C]"
                    >
                      <option value="B">Curva B — Resistivo (iluminação, TUG, chuveiro)</option>
                      <option value="C">Curva C — Indutivo (ar-condicionado, motores)</option>
                    </select>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Sensibilidade a picos de partida: B para luz, tomadas comuns e chuveiro; C
                      para ar-condicionado e motores.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor={`circuit-poles-${activeCircuitKey}`}
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Polos do disjuntor
                    </label>
                    <select
                      id={`circuit-poles-${activeCircuitKey}`}
                      aria-label={`Polos do circuito ${activeCircuitKey}`}
                      value={String(activeCircuit.poles)}
                      onChange={(e) =>
                        updateCircuitMeta(activeCircuitKey, {
                          poles: Number(e.target.value) as BreakerPoles,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C]"
                    >
                      <option value="1">1P — Monopolar (127 V fase + neutro)</option>
                      <option value="2">2P — Bipolar (220 V fase + fase)</option>
                      <option value="3">3P — Tripolar (trifásico)</option>
                    </select>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Quantidade de fases que o disjuntor interrompe simultaneamente.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor={`circuit-phase-${activeCircuitKey}`}
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Fase no quadro
                    </label>
                    <select
                      id={`circuit-phase-${activeCircuitKey}`}
                      aria-label={`Fase do circuito ${activeCircuitKey}`}
                      value={doc.circuitMeta?.[activeCircuitKey]?.phase ?? ''}
                      onChange={(e) =>
                        updateCircuitMeta(activeCircuitKey, {
                          phase: (e.target.value || undefined) as
                            | CircuitPhaseAssignment
                            | undefined,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C]"
                    >
                      <option value="">Automática ({activeCircuit.phase})</option>
                      {getAllowedPhasesForSystem(schedule.mainSupply.supplySystem).map((ph) => (
                        <option key={ph} value={ph}>
                          Fase {ph}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Em qual fase (R, S ou T) o circuito fica ligado para equilibrar a carga.
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
                  <label className="flex items-center justify-between gap-2 text-xs text-slate-800 dark:text-slate-100 cursor-pointer select-none">
                    <span className="flex items-center gap-2 font-medium">
                      <input
                        type="checkbox"
                        aria-label={`Proteção DR do circuito ${activeCircuitKey}`}
                        checked={activeCircuit.drProtected}
                        onChange={(e) =>
                          updateCircuitMeta(activeCircuitKey, { drProtected: e.target.checked })
                        }
                        className="rounded accent-[#EA580C]"
                      />
                      <span>Proteção DR (IDR 30 mA)</span>
                    </span>
                    {activeCircuit.requiresDr && !activeCircuit.drProtected && (
                      <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                        Obrigatório (área molhada)
                      </span>
                    )}
                  </label>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-5">
                    Proteção contra choques elétricos exigida pela NBR 5410 em banheiros, cozinhas,
                    lavanderias e áreas externas.
                  </p>
                </div>
              </div>
            )}
          </Modal>
        );
      })()}
    </div>
  );
}
