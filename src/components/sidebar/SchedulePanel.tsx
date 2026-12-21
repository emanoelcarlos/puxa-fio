import { useMemo, useState } from 'react';
import { UNASSIGNED_ROOM } from '../../constants/editor';
import { useProject } from '../../context/ProjectContext';
import type { SelectionRef } from '../../types/project';
import { getActiveFloorId, getProjectFloors } from '../../utils/floors';
import {
  computeScheduleAndBom,
  getBomItemLabel,
  getSymbolRoomName,
  type ScheduleScope,
} from '../../utils/schedule';
import { GripIcon } from '../common/Icons';

interface DragPayload {
  label: string;
  fromRoom: string;
}

interface SchedulePanelProps {
  setSelectedItems: (items: SelectionRef[]) => void;
  highlightedCircuit?: string | null;
  onToggleHighlightCircuit?: (circuit: string | null) => void;
  showToast: (msg: string) => void;
}

export function SchedulePanel({
  setSelectedItems,
  highlightedCircuit = null,
  onToggleHighlightCircuit,
  showToast,
}: SchedulePanelProps) {
  const { doc, commit } = useProject();
  const [dragPayload, setDragPayload] = useState<DragPayload | null>(null);
  const [scope, setScope] = useState<ScheduleScope>('active');

  const floors = useMemo(() => getProjectFloors(doc), [doc]);
  const activeFloorId = getActiveFloorId(doc);
  const activeFloorName = floors.find((f) => f.id === activeFloorId)?.name || 'Térreo';
  const effectiveScope: ScheduleScope = floors.length > 1 ? scope : 'active';

  const schedule = useMemo(
    () => computeScheduleAndBom(doc, effectiveScope),
    [doc, effectiveScope]
  );

  const circuitKeys = Object.keys(schedule.circuits).sort();
  const overloadedCircuits = circuitKeys.filter((k) => Boolean(schedule.circuits[k].overloadWarning));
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

  return (
    <div className="space-y-4">
      {floors.length > 1 && (
        <div
          role="group"
          aria-label="Escopo do quadro de cargas"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700"
        >
          <button
            type="button"
            onClick={() => setScope('active')}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold truncate cursor-pointer transition ${
              effectiveScope === 'active'
                ? 'bg-white dark:bg-slate-900 shadow-sm text-[#C2410C] dark:text-[#FB923C]'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {activeFloorName}
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold truncate cursor-pointer transition ${
              effectiveScope === 'all'
                ? 'bg-white dark:bg-slate-900 shadow-sm text-[#C2410C] dark:text-[#FB923C]'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Imóvel inteiro ({floors.length} pav.)
          </button>
        </div>
      )}

      <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold">Resumo Elétrico</h2>
          <span className="font-mono text-xs font-bold tabular-nums text-[#C2410C] dark:text-[#FB923C]">
            {schedule.totalVA} VA
          </span>
        </div>
        <div className="grid grid-cols-3 pt-1 text-center divide-x divide-slate-200 dark:divide-slate-700">
          <div className="px-2 py-1">
            <div className="font-mono font-bold text-sm tabular-nums">{schedule.lights}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Iluminação</div>
          </div>
          <div className="px-2 py-1">
            <div className="font-mono font-bold text-sm tabular-nums">{schedule.outlets}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Tomadas</div>
          </div>
          <div className="px-2 py-1">
            <div className="font-mono font-bold text-sm tabular-nums">{schedule.conduitMeters.toFixed(1)}m</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Eletrodutos</div>
          </div>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Circuitos (Quadro)
          </h2>
          {highlightedCircuit && onToggleHighlightCircuit && (
            <button
              type="button"
              onClick={() => onToggleHighlightCircuit(null)}
              className="text-[11px] font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline cursor-pointer"
            >
              Limpar destaque ({highlightedCircuit})
            </button>
          )}
        </div>
        {circuitKeys.length === 0 ? (
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-center">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Nenhum circuito definido
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Insira luminárias, tomadas ou cargas com circuito para calcular a demanda do quadro.
            </p>
          </div>
        ) : (
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-1.5 px-2">Circ.</th>
                    <th className="py-1.5 px-1.5 text-center">V</th>
                    <th className="py-1.5 px-1.5 text-right">Potência</th>
                    <th className="py-1.5 px-2 text-right">I / Disj.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                  {circuitKeys.map((circuitKey) => {
                    const circuit = schedule.circuits[circuitKey];
                    const isHighlighted = highlightedCircuit === circuitKey;
                    return (
                      <tr
                        key={circuitKey}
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
                        className={`cursor-pointer transition ${
                          isHighlighted
                            ? 'bg-[#EA580C]/15'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <td className="py-1.5 px-2">
                          <div className="flex items-center gap-1">
                            <span className="font-bold text-[#C2410C] dark:text-[#FB923C]">
                              {circuitKey}
                            </span>
                            {circuit.overloadWarning && (
                              <span
                                title={circuit.overloadWarning}
                                className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-400 text-[9px] font-bold"
                              >
                                !
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {circuit.points} pt{circuit.points === 1 ? '' : 's'}
                          </div>
                        </td>
                        <td className="py-1.5 px-1 text-center">
                          <button
                            type="button"
                            aria-label={`Alternar tensão do circuito ${circuitKey}`}
                            title="Clique para alternar entre 127V e 220V"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleCircuitVoltage(circuitKey, circuit.voltage);
                            }}
                            className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition"
                          >
                            {circuit.voltage}V
                          </button>
                        </td>
                        <td className="py-1.5 px-1.5 text-right">{circuit.va} VA</td>
                        <td className="py-1.5 px-2 text-right">
                          <div
                            className={
                              circuit.overloadWarning
                                ? 'font-semibold text-amber-700 dark:text-amber-400'
                                : ''
                            }
                          >
                            {circuit.currentAmps.toFixed(1)} A
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {circuit.suggestedBreakerAmps}A / {circuit.suggestedGauge}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {overloadedCircuits.length > 0 && (
                <div className="px-2.5 py-2 border-t border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] text-amber-800 dark:text-amber-300 space-y-0.5">
                  <p className="font-semibold">Atenção NBR 5410:</p>
                  {overloadedCircuits.map((key) => (
                    <p key={key}>
                      <strong className="font-mono">{key}:</strong>{' '}
                      {schedule.circuits[key].overloadWarning}
                    </p>
                  ))}
                </div>
              )}
            </div>
        )}
      </div>

      {schedule.cables.length > 0 && (
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
            Cabeamento Estimado
          </h2>
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                <tr>
                  <th className="py-1.5 px-2">Bitola</th>
                  <th className="py-1.5 px-1 text-right" title="Fase">F</th>
                  <th className="py-1.5 px-1 text-right" title="Neutro">N</th>
                  <th className="py-1.5 px-1 text-right" title="Terra">T</th>
                  <th className="py-1.5 px-1 text-right" title="Retorno">R</th>
                  <th className="py-1.5 px-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                {schedule.cables.map((cable) => (
                  <tr key={cable.gauge}>
                    <td className="py-1.5 px-2 font-bold text-[#C2410C] dark:text-[#FB923C]">
                      {cable.gauge}
                    </td>
                    <td className="py-1.5 px-1 text-right">{cable.phaseMeters.toFixed(1)}</td>
                    <td className="py-1.5 px-1 text-right">{cable.neutralMeters.toFixed(1)}</td>
                    <td className="py-1.5 px-1 text-right">{cable.groundMeters.toFixed(1)}</td>
                    <td className="py-1.5 px-1 text-right">{cable.returnMeters.toFixed(1)}</td>
                    <td className="py-1.5 px-2 text-right font-semibold">
                      {cable.totalMeters.toFixed(1)}m
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {schedule.roomCompliance.length > 0 &&
        (() => {
          const okCount = schedule.roomCompliance.filter((r) => r.isCompliant).length;
          return (
            <div>
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Verificação NBR 5410
                </h2>
                <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                  {okCount}/{schedule.roomCompliance.length} OK
                </span>
              </div>
              <ul className="space-y-1.5 text-[11px]">
                {schedule.roomCompliance.map((entry) => (
                  <li
                    key={entry.room}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-700 dark:text-slate-200 truncate">
                        {entry.room}{' '}
                        <span className="font-mono font-normal text-slate-500 dark:text-slate-400">
                          ({entry.areaM2.toFixed(1).replace('.', ',')} m²)
                        </span>
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold shrink-0 ${
                          entry.isCompliant
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {entry.isCompliant ? 'OK' : 'Ajustar'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between font-mono tabular-nums text-[10px]">
                      <span
                        className={
                          entry.lightingOk
                            ? 'text-slate-600 dark:text-slate-300'
                            : 'text-amber-700 dark:text-amber-400 font-semibold'
                        }
                      >
                        Luz: {entry.installedLightingVA}/{entry.requiredLightingVA} VA
                      </span>
                      <span
                        className={
                          entry.tugOk
                            ? 'text-slate-600 dark:text-slate-300'
                            : 'text-amber-700 dark:text-amber-400 font-semibold'
                        }
                      >
                        TUGs: {entry.installedTugCount}/{entry.requiredTugCount}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          );
        })()}

      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Lista de Materiais
          </h2>
          <label className="flex items-center gap-1.5 text-[11px] font-medium cursor-pointer select-none">
            <input
              type="checkbox"
              checked={Boolean(doc.bomByRoom)}
              onChange={(e) => commit((d) => ({ ...d, bomByRoom: e.target.checked }))}
              className="rounded accent-[#EA580C]"
            />
            <span>Por cômodo</span>
          </label>
        </div>

        {doc.bomByRoom ? (
          visibleRooms.length === 0 ? (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-center">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Nenhum material na planta
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Adicione símbolos NBR e rótulos de cômodo para gerar a lista por ambiente.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5 text-xs">
              {visibleRooms.map((room) => {
                const roomItems = Object.entries(schedule.bomByRoomMap[room]);
                const isDropTarget =
                  effectiveScope === 'active' &&
                  dragPayload !== null &&
                  dragPayload.fromRoom !== room;

                return (
                  <li
                    key={room}
                    onDragOver={(e) => {
                      if (effectiveScope === 'active') e.preventDefault();
                    }}
                    onDrop={(e) => {
                      if (effectiveScope !== 'active') return;
                      e.preventDefault();
                      handleRoomDrop(room);
                    }}
                    className={`rounded-xl border overflow-hidden bg-white dark:bg-slate-900 transition ${
                      isDropTarget
                        ? 'border-[#EA580C] bg-[#FFF7ED]/40 dark:bg-[#EA580C]/10'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center justify-between">
                      <span className="truncate">{room}</span>
                      {isDropTarget && (
                        <span className="text-[10px] font-semibold normal-case text-[#C2410C] dark:text-[#FB923C] shrink-0">
                          soltar aqui
                        </span>
                      )}
                    </div>
                    {roomItems.length === 0 ? (
                      <p className="px-2.5 py-2 text-[11px] text-slate-500 dark:text-slate-400">
                        Nenhum item elétrico neste cômodo
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-200/80 dark:divide-slate-800">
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
                            className="group flex items-center justify-between gap-2 py-1.5 px-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition"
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
                  </li>
                );
              })}
            </ul>
          )
        ) : bomEntries.length === 0 ? (
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-center">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Nenhum material na planta
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Insira símbolos do catálogo à esquerda para preencher a lista de materiais.
            </p>
          </div>
        ) : (
          <ul className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200/80 dark:divide-slate-800 overflow-hidden bg-white dark:bg-slate-900 text-xs">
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
                className="flex items-center justify-between py-1.5 px-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition"
              >
                <span className="pr-2 leading-snug text-slate-700 dark:text-slate-200">{name}</span>
                <span className="font-mono font-bold tabular-nums text-[#C2410C] dark:text-[#FB923C] shrink-0">
                  {qty}x
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
