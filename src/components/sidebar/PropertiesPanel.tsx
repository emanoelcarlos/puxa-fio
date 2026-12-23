import { useEffect, useState } from 'react';
import { PIXELS_PER_METER } from '../../constants/editor';
import { SYMBOL_CATALOG } from '../../constants/symbolCatalog';
import { useProject } from '../../context/ProjectContext';
import type { AlignAction, DocumentElementByKind, FlipAxis, LayerDirection } from '../../types/editor';
import type {
  ConduitDiameterMm,
  ConduitItem,
  ConduitMaterial,
  ConduitStyle,
  ConduitWires,
  ElementKind,
  SelectionRef,
  SwitchSectionType,
  SymbolItem,
  WallItem,
} from '../../types/project';
import {
  computePolygonAreaM2,
  computePolygonPerimeterM,
  createRectPolygon,
  resizeWallLengthMeters,
} from '../../utils/geometry';
import { getDefaultSectionsForSwitch, isMultiSwitchSymbol } from '../../utils/normalize';
import {
  computeConduitFill,
  getAutoSymbolRoomName,
  suggestConduitWires,
} from '../../utils/schedule';
import {
  AlignBottomIcon,
  AlignCenterHIcon,
  AlignCenterVIcon,
  AlignLeftIcon,
  AlignRightIcon,
  AlignTopIcon,
  CloseIcon,
  DistributeHIcon,
  DistributeVIcon,
  FlipHorizontalIcon,
  FlipVerticalIcon,
  LockIcon,
  TrashIcon,
  UnlockIcon,
} from '../common/Icons';
import { LayerOrderControls } from './LayerOrderControls';

function WallLengthField({
  wall,
  onResize,
}: {
  wall: WallItem;
  onResize: (patch: Pick<WallItem, 'x2' | 'y2'>) => void;
}) {
  const currentMeters = Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1) / PIXELS_PER_METER;
  const formatted = currentMeters.toFixed(2);
  const [draft, setDraft] = useState(formatted);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(formatted);
  }, [wall.id, formatted, focused]);

  const applyValue = (raw: string) => {
    const parsed = parseFloat(raw.replace(',', '.'));
    if (!Number.isNaN(parsed) && parsed >= 0.1) {
      onResize(resizeWallLengthMeters(wall, Math.min(50, parsed)));
    }
  };

  return (
    <div>
      <label htmlFor="wall-length-m" className="block text-[11px] text-slate-500 mb-1">
        Comprimento (m)
      </label>
      <input
        id="wall-length-m"
        type="number"
        step="0.1"
        min="0.1"
        max="50"
        value={draft}
        onFocus={() => setFocused(true)}
        onChange={(e) => {
          setDraft(e.target.value);
          applyValue(e.target.value);
        }}
        onBlur={() => {
          setFocused(false);
          setDraft(formatted);
        }}
        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
      />
    </div>
  );
}

interface PropertiesPanelProps {
  selectedItems: SelectionRef[];
  onDeleteSelected: () => void;
  onFlipSelected: (axis: FlipAxis) => void;
  onAlignSelected?: (action: AlignAction) => void;
  onGroup: () => void;
  onUngroup: () => void;
  onToggleLockSelected?: () => void;
  onUnlockAll?: () => void;
  onChangeLayer: (direction: LayerDirection) => void;
  calibratingImageId?: string | null;
  onStartImageCalibration?: (imageId: string) => void;
  onCancelImageCalibration?: () => void;
}

export function PropertiesPanel({
  selectedItems,
  onDeleteSelected,
  onFlipSelected,
  onAlignSelected,
  onGroup,
  onUngroup,
  onToggleLockSelected,
  onUnlockAll,
  onChangeLayer,
  calibratingImageId = null,
  onStartImageCalibration,
  onCancelImageCalibration,
}: PropertiesPanelProps) {
  const { doc, commit } = useProject();

  const findObj = <K extends ElementKind>(ref: { kind: K; id: string }): DocumentElementByKind<K> | undefined => {
    switch (ref.kind) {
      case 'symbol':
        return doc.symbols.find((x) => x.id === ref.id) as DocumentElementByKind<K> | undefined;
      case 'wall':
        return doc.walls.find((x) => x.id === ref.id) as DocumentElementByKind<K> | undefined;
      case 'conduit':
        return doc.conduits.find((x) => x.id === ref.id) as DocumentElementByKind<K> | undefined;
      case 'text':
        return doc.texts.find((x) => x.id === ref.id) as DocumentElementByKind<K> | undefined;
      case 'image':
        return doc.images.find((x) => x.id === ref.id) as DocumentElementByKind<K> | undefined;
      case 'dimension':
        return (doc.dimensions || []).find((x) => x.id === ref.id) as
          | DocumentElementByKind<K>
          | undefined;
    }
  };

  const updateItem = <K extends ElementKind>(
    kind: K,
    id: string,
    patch:
      | Partial<DocumentElementByKind<K>>
      | ((el: DocumentElementByKind<K>) => Partial<DocumentElementByKind<K>>)
  ) => {
    commit((d) => {
      const apply = <T extends { id: string }>(list: T[]) =>
        list.map((el) => {
          if (el.id !== id) return el;
          const resolved =
            typeof patch === 'function' ? patch(el as unknown as DocumentElementByKind<K>) : patch;
          return { ...el, ...resolved };
        });

      switch (kind) {
        case 'symbol':
          return { ...d, symbols: apply(d.symbols) };
        case 'wall':
          return { ...d, walls: apply(d.walls) };
        case 'conduit':
          return { ...d, conduits: apply(d.conduits) };
        case 'text':
          return { ...d, texts: apply(d.texts) };
        case 'image':
          return { ...d, images: apply(d.images) };
        case 'dimension':
          return { ...d, dimensions: apply(d.dimensions || []) };
        default:
          return d;
      }
    });
  };

  const validSelected = selectedItems.filter((ref) => Boolean(findObj(ref)));
  const lockedCount =
    doc.symbols.filter((i) => i.locked).length +
    doc.walls.filter((i) => i.locked).length +
    doc.conduits.filter((i) => i.locked).length +
    doc.texts.filter((i) => i.locked).length +
    doc.images.filter((i) => i.locked).length +
    (doc.dimensions || []).filter((i) => i.locked).length;

  const handleUnlockAll = () => {
    if (onUnlockAll) {
      onUnlockAll();
      return;
    }
    commit((d) => ({
      ...d,
      symbols: d.symbols.map((i) => (i.locked ? { ...i, locked: false } : i)),
      walls: d.walls.map((i) => (i.locked ? { ...i, locked: false } : i)),
      conduits: d.conduits.map((i) => (i.locked ? { ...i, locked: false } : i)),
      texts: d.texts.map((i) => (i.locked ? { ...i, locked: false } : i)),
      images: d.images.map((i) => (i.locked ? { ...i, locked: false } : i)),
      dimensions: (d.dimensions || []).map((i) => (i.locked ? { ...i, locked: false } : i)),
    }));
  };

  const handleToggleLockSelection = () => {
    if (onToggleLockSelected) {
      onToggleLockSelected();
      return;
    }
    const nextLocked = !validSelected.every((ref) => Boolean(findObj(ref)?.locked));
    const keys = new Set(validSelected.map((r) => `${r.kind}:${r.id}`));
    commit((d) => ({
      ...d,
      symbols: d.symbols.map((i) => (keys.has(`symbol:${i.id}`) ? { ...i, locked: nextLocked } : i)),
      walls: d.walls.map((i) => (keys.has(`wall:${i.id}`) ? { ...i, locked: nextLocked } : i)),
      conduits: d.conduits.map((i) => (keys.has(`conduit:${i.id}`) ? { ...i, locked: nextLocked } : i)),
      texts: d.texts.map((i) => (keys.has(`text:${i.id}`) ? { ...i, locked: nextLocked } : i)),
      images: d.images.map((i) => (keys.has(`image:${i.id}`) ? { ...i, locked: nextLocked } : i)),
      dimensions: (d.dimensions || []).map((i) =>
        keys.has(`dimension:${i.id}`) ? { ...i, locked: nextLocked } : i
      ),
    }));
  };

  if (validSelected.length === 0) {
    const shortcuts: Array<[string, string]> = [
      ['Ferramentas', 'S M P E C R A I'],
      ['Copiar / Colar', 'Ctrl+C / V'],
      ['Duplicar', 'Ctrl+D'],
      ['Desfazer / Refazer', 'Ctrl+Z / Y'],
      ['Agrupar / Bloquear', 'Ctrl+G / L'],
      ['Mover seleção', 'Setas (+Shift)'],
      ['Girar / Espelhar', 'G / H / V'],
      ['Excluir seleção', 'Del'],
    ];

    return (
      <div className="py-5 px-1 space-y-4">
        <div className="text-center space-y-1">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Nenhum elemento selecionado
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            Selecione um item na planta para editar.
          </p>
        </div>

        {lockedCount > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <LockIcon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                {lockedCount} {lockedCount === 1 ? 'elemento bloqueado' : 'elementos bloqueados'}
              </span>
            </span>
            <button
              type="button"
              onClick={handleUnlockAll}
              className="font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline shrink-0"
            >
              Desbloquear todos
            </button>
          </div>
        )}

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Atalhos úteis:
          </p>
          <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 text-[11px]">
            {shortcuts.map(([action, keys]) => (
              <div key={action} className="py-1 flex items-center justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">{action}</dt>
                <dd>
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 font-mono text-[10px] text-slate-700 dark:text-slate-200">
                    {keys}
                  </kbd>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    );
  }

  if (validSelected.length > 1) {
    const allLocked = validSelected.every((ref) => Boolean(findObj(ref)?.locked));
    return (
      <div className="space-y-3.5">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="font-bold text-sm">{validSelected.length} elementos selecionados</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Seleção múltipla</p>
          </div>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={handleToggleLockSelection}
              title={allLocked ? 'Desbloquear seleção (Ctrl+L)' : 'Bloquear seleção (Ctrl+L)'}
              aria-label={allLocked ? 'Desbloquear seleção' : 'Bloquear seleção'}
              className={`p-2 rounded-lg cursor-pointer transition ${
                allLocked
                  ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {allLocked ? <LockIcon /> : <UnlockIcon />}
            </button>
            <button
              type="button"
              onClick={onDeleteSelected}
              title="Excluir (Del)"
              className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer transition"
            >
              <TrashIcon />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleLockSelection}
          className={`w-full py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition ${
            allLocked
              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          {allLocked ? <UnlockIcon className="w-3.5 h-3.5" /> : <LockIcon className="w-3.5 h-3.5" />}
          <span>{allLocked ? 'Desbloquear selecionados (Ctrl+L)' : 'Bloquear selecionados (Ctrl+L)'}</span>
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onGroup}
            className="py-1.5 px-2.5 rounded-lg bg-[#EA580C]/15 hover:bg-[#EA580C]/25 text-[#C2410C] dark:text-[#FB923C] text-xs font-semibold transition"
          >
            Agrupar (Ctrl+G)
          </button>
          <button
            type="button"
            onClick={onUngroup}
            className="py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition"
          >
            Desagrupar
          </button>
        </div>

        {onAlignSelected && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Alinhamento e Distribuição
            </p>
            <div className="flex items-center gap-1">
              <div className="flex-1 grid grid-cols-6 gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                {(
                  [
                    ['left', 'Esquerda', <AlignLeftIcon key="l" />],
                    ['center-x', 'Centro H', <AlignCenterHIcon key="cx" />],
                    ['right', 'Direita', <AlignRightIcon key="r" />],
                    ['top', 'Topo', <AlignTopIcon key="t" />],
                    ['center-y', 'Centro V', <AlignCenterVIcon key="cy" />],
                    ['bottom', 'Base', <AlignBottomIcon key="b" />],
                  ] as const
                ).map(([action, label, icon]) => (
                  <button
                    key={action}
                    type="button"
                    title={`Alinhar: ${label}`}
                    aria-label={label}
                    onClick={() => onAlignSelected(action)}
                    className="h-7 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-white transition"
                  >
                    {icon}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shrink-0">
                <button
                  type="button"
                  disabled={validSelected.length < 3}
                  title="Distribuir horizontalmente"
                  aria-label="Distribuir Horiz."
                  onClick={() => onAlignSelected('distribute-x')}
                  className="w-7 h-7 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 disabled:opacity-35 disabled:cursor-not-allowed transition"
                >
                  <DistributeHIcon />
                </button>
                <button
                  type="button"
                  disabled={validSelected.length < 3}
                  title="Distribuir verticalmente"
                  aria-label="Distribuir Vert."
                  onClick={() => onAlignSelected('distribute-y')}
                  className="w-7 h-7 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 disabled:opacity-35 disabled:cursor-not-allowed transition"
                >
                  <DistributeVIcon />
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Espelhar</p>
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => onFlipSelected('horizontal')}
              title="Espelhar horizontalmente (H)"
              className="h-7 rounded-md flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-white transition"
            >
              <FlipHorizontalIcon />
              <span>Horizontal</span>
            </button>
            <button
              type="button"
              onClick={() => onFlipSelected('vertical')}
              title="Espelhar verticalmente (V)"
              className="h-7 rounded-md flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-white transition"
            >
              <FlipVerticalIcon />
              <span>Vertical</span>
            </button>
          </div>
        </div>

        <LayerOrderControls onChangeLayer={onChangeLayer} />
      </div>
    );
  }

  const singleRef = validSelected[0];
  const singleObj = findObj(singleRef)!;
  const singleLocked = Boolean(singleObj.locked);

  const renderTitle = () => {
    switch (singleRef.kind) {
      case 'symbol': {
        const sym = singleObj as SymbolItem;
        return SYMBOL_CATALOG[sym.type]?.name || sym.type;
      }
      case 'text':
        return findObj({ kind: 'text', id: singleRef.id })?.label || 'Cômodo';
      case 'conduit': {
        const cond = singleObj as ConduitItem;
        return `Trecho ${cond.circuit || 'C1'}`;
      }
      case 'wall': {
        const wall = findObj({ kind: 'wall', id: singleRef.id })!;
        const lenM = (Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1) / PIXELS_PER_METER).toFixed(2);
        return `Parede (${lenM} m)`;
      }
      case 'image':
        return 'Imagem de Referência';
      case 'dimension': {
        const dim = findObj({ kind: 'dimension', id: singleRef.id })!;
        const lenM = (Math.hypot(dim.x2 - dim.x1, dim.y2 - dim.y1) / PIXELS_PER_METER)
          .toFixed(2)
          .replace('.', ',');
        return `Cota (${lenM} m)`;
      }
    }
  };

  const renderTypeLabel = () => {
    switch (singleRef.kind) {
      case 'symbol': {
        const sym = singleObj as SymbolItem;
        return SYMBOL_CATALOG[sym.type]?.isArch ? 'Arquitetura' : 'Símbolo NBR';
      }
      case 'text':
        return 'Rótulo de Cômodo';
      case 'conduit':
        return 'Eletroduto';
      case 'wall':
        return 'Parede';
      case 'image':
        return 'Imagem de Referência';
      case 'dimension':
        return 'Cota Permanente';
    }
  };

  const roomOptions = Array.from(
    new Set(doc.texts.map((t) => String(t.label || '').trim().toUpperCase()).filter(Boolean))
  );

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <h2 className="font-bold text-sm truncate">{renderTitle()}</h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{renderTypeLabel()}</p>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleLockSelection}
            title={singleLocked ? 'Desbloquear elemento (Ctrl+L)' : 'Bloquear elemento (Ctrl+L)'}
            aria-label={singleLocked ? 'Desbloquear elemento' : 'Bloquear elemento'}
            className={`p-2 rounded-lg cursor-pointer transition ${
              singleLocked
                ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {singleLocked ? <LockIcon /> : <UnlockIcon />}
          </button>
          <button
            type="button"
            onClick={onDeleteSelected}
            title="Excluir (Del)"
            className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer transition"
          >
            <TrashIcon />
          </button>
        </div>
      </div>

      {singleLocked && (
        <div className="pb-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400 min-w-0">
            <LockIcon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="truncate">Elemento bloqueado</span>
          </span>
          <button
            type="button"
            onClick={handleToggleLockSelection}
            className="font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline shrink-0"
          >
            Desbloquear
          </button>
        </div>
      )}

      {singleRef.kind === 'symbol' &&
        (() => {
          const sym = findObj({ kind: 'symbol', id: singleRef.id })!;
          const secs =
            Array.isArray(sym.sections) && sym.sections.length > 0
              ? sym.sections
              : getDefaultSectionsForSwitch(sym.type);
          const maxButtons = sym.type === 'switch_outlet' ? 3 : 4;

          return (
            <div className="space-y-2.5">
              {sym.type === 'door' &&
                (() => {
                  const widthCm = Math.round((sym.widthMeters || 0.8) * 100);
                  const presets = [60, 70, 80, 90];
                  return (
                    <div className="space-y-1.5">
                      <label htmlFor="door-width-cm" className="block text-[11px] text-slate-500">
                        Largura da Porta (cm)
                      </label>
                      <input
                        id="door-width-cm"
                        type="number"
                        step="5"
                        min="40"
                        max="240"
                        value={widthCm}
                        onChange={(e) => {
                          const cm = Number(e.target.value);
                          if (!Number.isNaN(cm) && cm > 0) {
                            updateItem('symbol', sym.id, { widthMeters: cm / 100 });
                          }
                        }}
                        onBlur={() => {
                          const clamped = Math.max(40, Math.min(240, widthCm));
                          if (clamped !== widthCm) {
                            updateItem('symbol', sym.id, { widthMeters: clamped / 100 });
                          }
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                      />
                      <div className="grid grid-cols-4 gap-1">
                        {presets.map((cm) => (
                          <button
                            key={cm}
                            type="button"
                            onClick={() => updateItem('symbol', sym.id, { widthMeters: cm / 100 })}
                            className={`py-1 rounded-lg font-mono text-[11px] font-medium cursor-pointer transition ${
                              widthCm === cm
                                ? 'bg-[#EA580C]/15 text-[#C2410C] dark:text-[#FB923C] font-semibold'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            {cm} cm
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}

              {sym.type === 'window' && (
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Largura da Janela (m)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.4"
                    max="4"
                    value={(sym.widthMeters || 1.2).toFixed(2)}
                    onChange={(e) => updateItem('symbol', sym.id, { widthMeters: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              )}

              {sym.type === 'internet_point' && (
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Identificação do Ponto</label>
                  <input
                    type="text"
                    value={sym.customTag ?? 'LOG'}
                    onChange={(e) => updateItem('symbol', sym.id, { customTag: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              )}

              {isMultiSwitchSymbol(sym.type) && (
                <div className="py-2.5 border-y border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      Teclas / Seções ({secs.length})
                    </span>
                    {secs.length < maxButtons && (
                      <button
                        type="button"
                        onClick={() =>
                          updateItem('symbol', sym.id, (el) => ({
                            sections: [...(el.sections || secs), 'simple' as const],
                          }))
                        }
                        className="text-[11px] font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline"
                      >
                        + Tecla
                      </button>
                    )}
                  </div>
                  {secs.map((sec, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <span className="text-[11px] font-mono text-slate-500 w-5">#{idx + 1}</span>
                      <select
                        value={sec}
                        onChange={(e) =>
                          updateItem('symbol', sym.id, (el) => {
                            const next = [...(el.sections || secs)];
                            next[idx] = e.target.value as SwitchSectionType;
                            return { sections: next };
                          })
                        }
                        className="flex-1 px-2 py-1 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      >
                        <option value="simple">Simples (1S)</option>
                        <option value="parallel">Paralelo (3-Way)</option>
                        <option value="inter">Intermediário (4-Way)</option>
                        <option value="bipolar">Bipolar</option>
                      </select>
                      {secs.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            updateItem('symbol', sym.id, (el) => {
                              const next = [...(el.sections || secs)];
                              next.splice(idx, 1);
                              return { sections: next };
                            })
                          }
                          aria-label={`Remover seção ${idx + 1}`}
                          className="p-1 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                        >
                          <CloseIcon className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {!SYMBOL_CATALOG[sym.type]?.isArch && (
                <>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Cômodo / Ambiente</label>
                    <select
                      value={(sym.customRoom || '').trim().toUpperCase()}
                      onChange={(e) => updateItem('symbol', sym.id, { customRoom: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    >
                      <option value="">Automático ({getAutoSymbolRoomName(sym, doc.texts)})</option>
                      {roomOptions.map((room) => (
                        <option key={room} value={room}>
                          {room}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Circuito</label>
                      <input
                        type="text"
                        value={sym.circuit || ''}
                        onChange={(e) => updateItem('symbol', sym.id, { circuit: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Potência (VA)</label>
                      <input
                        type="number"
                        step="10"
                        min="0"
                        value={sym.power || 0}
                        onChange={(e) => updateItem('symbol', sym.id, { power: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Letra de Comando</label>
                    <input
                      type="text"
                      value={sym.command || ''}
                      onChange={(e) => updateItem('symbol', sym.id, { command: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Rotação (°)</label>
                  <input
                    type="number"
                    step="15"
                    value={sym.rotation || 0}
                    onChange={(e) => updateItem('symbol', sym.id, { rotation: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Escala</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.4"
                    max="2.5"
                    value={(sym.scale || 1).toFixed(1)}
                    onChange={(e) => updateItem('symbol', sym.id, { scale: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => onFlipSelected('horizontal')}
                  title="Espelhar horizontalmente (H)"
                  className="h-7 rounded-md flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-white transition"
                >
                  <FlipHorizontalIcon />
                  <span>Horizontal</span>
                </button>
                <button
                  type="button"
                  onClick={() => onFlipSelected('vertical')}
                  title="Espelhar verticalmente (V)"
                  className="h-7 rounded-md flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-white transition"
                >
                  <FlipVerticalIcon />
                  <span>Vertical</span>
                </button>
              </div>
              <LayerOrderControls onChangeLayer={onChangeLayer} />
            </div>
          );
        })()}

      {singleRef.kind === 'text' &&
        (() => {
          const textItem = findObj({ kind: 'text', id: singleRef.id })!;
          const hasPoly = Array.isArray(textItem.polygon) && textItem.polygon.length >= 3;
          const polyArea = hasPoly ? computePolygonAreaM2(textItem.polygon!) : null;
          const polyPerim = hasPoly ? computePolygonPerimeterM(textItem.polygon!) : null;

          return (
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Nome do Cômodo</label>
                <input
                  type="text"
                  value={textItem.label || ''}
                  onChange={(e) => updateItem('text', textItem.id, { label: e.target.value.toUpperCase() })}
                  className="w-full px-2.5 py-1.5 text-xs font-semibold uppercase rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Área / Obs.</label>
                  <input
                    type="text"
                    value={textItem.area || ''}
                    onChange={(e) => updateItem('text', textItem.id, { area: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label htmlFor="room-perimeter-m" className="block text-[11px] text-slate-500 mb-1">
                    Perímetro (m)
                  </label>
                  <input
                    id="room-perimeter-m"
                    type="number"
                    min="0"
                    step="0.5"
                    placeholder="Auto"
                    value={
                      hasPoly && polyPerim
                        ? polyPerim.toFixed(1)
                        : textItem.perimeterMeters !== undefined
                          ? String(textItem.perimeterMeters)
                          : ''
                    }
                    disabled={hasPoly}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      updateItem('text', textItem.id, {
                        perimeterMeters: Number.isFinite(val) && val > 0 ? val : undefined,
                      });
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-70"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Polígono do Cômodo
                  </span>
                  {hasPoly && polyArea ? (
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {polyArea.toFixed(1).replace('.', ',')} m² | {polyPerim?.toFixed(1).replace('.', ',')} m
                    </span>
                  ) : null}
                </div>
                {hasPoly ? (
                  <button
                    type="button"
                    onClick={() => updateItem('text', textItem.id, { polygon: undefined })}
                    className="w-full py-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-rose-400 hover:text-rose-600 text-xs font-medium transition"
                  >
                    Remover contorno do cômodo
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const poly = createRectPolygon(textItem.x, textItem.y, 4, 3);
                      const a = computePolygonAreaM2(poly);
                      const p = computePolygonPerimeterM(poly);
                      updateItem('text', textItem.id, {
                        polygon: poly,
                        area: `${a.toFixed(1).replace('.', ',')} m²`,
                        perimeterMeters: Math.round(p * 100) / 100,
                      });
                    }}
                    className="w-full py-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#EA580C] hover:text-[#C2410C] dark:hover:text-[#FB923C] text-xs font-semibold transition"
                  >
                    Criar polígono (4m × 3m)
                  </button>
                )}
              </div>

              <LayerOrderControls onChangeLayer={onChangeLayer} />
            </div>
          );
        })()}

      {singleRef.kind === 'conduit' &&
        (() => {
          const cond = findObj({ kind: 'conduit', id: singleRef.id })!;
          const fillInfo = computeConduitFill(cond);
          const wireFields: Array<[keyof ConduitWires, string]> = [
            ['phase', 'Fase'],
            ['neutral', 'Neutro'],
            ['ground', 'Terra'],
            ['returnW', 'Retorno'],
          ];

          return (
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Circuito (Rótulo)</label>
                <input
                  type="text"
                  value={cond.circuit || ''}
                  onChange={(e) => updateItem('conduit', cond.id, { circuit: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Traçado</label>
                  <select
                    value={cond.style || 'ceiling'}
                    onChange={(e) => updateItem('conduit', cond.id, { style: e.target.value as ConduitStyle })}
                    className="w-full px-2 py-1.5 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="ceiling">Embutido no Teto</option>
                    <option value="wall">Embutido na Parede</option>
                    <option value="apparent">Aparente</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Bitola do Fio</label>
                  <input
                    type="text"
                    value={cond.gauge || '2,5mm²'}
                    onChange={(e) => updateItem('conduit', cond.id, { gauge: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="conduit-material" className="block text-[11px] text-slate-500 mb-1">
                    Tipo de Eletroduto
                  </label>
                  <select
                    id="conduit-material"
                    value={cond.material || 'corrugated'}
                    onChange={(e) =>
                      updateItem('conduit', cond.id, {
                        material: e.target.value as ConduitMaterial,
                      })
                    }
                    className="w-full px-2 py-1.5 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="corrugated">Corrugado</option>
                    <option value="rigid">Rígido PVC</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="conduit-diameter" className="block text-[11px] text-slate-500 mb-1">
                    Diâmetro Nominal
                  </label>
                  <select
                    id="conduit-diameter"
                    value={String(cond.diameterMm || 20)}
                    onChange={(e) =>
                      updateItem('conduit', cond.id, {
                        diameterMm: Number(e.target.value) as ConduitDiameterMm,
                      })
                    }
                    className="w-full px-2 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="20">Ø 20 mm (3/4&quot;)</option>
                    <option value="25">Ø 25 mm (1&quot;)</option>
                    <option value="32">Ø 32 mm (1¼&quot;)</option>
                  </select>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] text-slate-500">Condutores (NBR 5444)</label>
                  <button
                    type="button"
                    onClick={() => {
                      const suggestion = suggestConduitWires(cond, doc);
                      updateItem('conduit', cond.id, {
                        wires: suggestion.wires,
                        gauge: suggestion.gauge,
                        circuit: suggestion.circuit,
                      });
                    }}
                    className="text-[11px] font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline cursor-pointer"
                  >
                    Sugerir condutores
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-center">
                  {wireFields.map(([key, label]) => (
                    <label key={key} className="block">
                      <span className="text-[11px] text-slate-500">{label}</span>
                      <input
                        type="number"
                        min="0"
                        max="12"
                        value={cond.wires?.[key] || 0}
                        onChange={(e) =>
                          updateItem('conduit', cond.id, (el) => ({
                            wires: { ...el.wires, [key]: Math.max(0, Number(e.target.value)) },
                          }))
                        }
                        className="w-full py-1 px-1 text-xs font-mono text-center rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C]"
                      />
                    </label>
                  ))}
                </div>
                {fillInfo.totalWires > 0 && (
                  <div
                    className={`mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1 text-[11px] ${
                      fillInfo.isOverfilled
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span>Taxa de ocupação</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {Math.round(fillInfo.fillPercent)}% / {fillInfo.maxFillPercent}% máx.
                      </span>
                    </div>
                    {fillInfo.isOverfilled && (
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span>Acima do limite NBR 5410</span>
                        {fillInfo.recommendedDiameterMm > (cond.diameterMm || 20) && (
                          <button
                            type="button"
                            onClick={() =>
                              updateItem('conduit', cond.id, {
                                diameterMm: fillInfo.recommendedDiameterMm,
                              })
                            }
                            className="font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline shrink-0"
                          >
                            Usar Ø {fillInfo.recommendedDiameterMm} mm
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <LayerOrderControls onChangeLayer={onChangeLayer} />
            </div>
          );
        })()}

      {singleRef.kind === 'wall' &&
        (() => {
          const wall = findObj({ kind: 'wall', id: singleRef.id })!;
          return (
            <div className="space-y-2.5">
              <WallLengthField
                wall={wall}
                onResize={(patch) => updateItem('wall', wall.id, patch)}
              />
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Espessura (px)</label>
                <input
                  type="number"
                  min="2"
                  max="24"
                  value={wall.thickness || 8}
                  onChange={(e) => updateItem('wall', wall.id, { thickness: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <LayerOrderControls onChangeLayer={onChangeLayer} />
            </div>
          );
        })()}

      {singleRef.kind === 'image' &&
        (() => {
          const img = findObj({ kind: 'image', id: singleRef.id })!;
          return (
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  Opacidade ({Math.round((img.opacity ?? 0.65) * 100)}%)
                </label>
                <input
                  type="range"
                  min="0.1"
                  max="1"
                  step="0.05"
                  value={img.opacity ?? 0.65}
                  onChange={(e) => updateItem('image', img.id, { opacity: Number(e.target.value) })}
                  className="w-full accent-[#EA580C]"
                />
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(img.locked)}
                  onChange={(e) => updateItem('image', img.id, { locked: e.target.checked })}
                  className="rounded accent-[#EA580C]"
                />
                <span>Bloquear posição da imagem</span>
              </label>
              {onStartImageCalibration && (
                <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  {calibratingImageId === img.id ? (
                    <div className="space-y-2">
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                        Clique em 2 pontos de uma medida conhecida na planta para ajustar a escala.
                      </p>
                      <button
                        type="button"
                        onClick={onCancelImageCalibration}
                        className="w-full py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                      >
                        Cancelar calibração
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onStartImageCalibration(img.id)}
                      className="w-full py-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#EA580C] hover:text-[#C2410C] dark:hover:text-[#FB923C] text-xs font-semibold transition"
                    >
                      Calibrar escala (2 pontos)
                    </button>
                  )}
                </div>
              )}
              <LayerOrderControls onChangeLayer={onChangeLayer} />
            </div>
          );
        })()}

      {singleRef.kind === 'dimension' &&
        (() => {
          const dim = findObj({ kind: 'dimension', id: singleRef.id })!;
          const lenM = (Math.hypot(dim.x2 - dim.x1, dim.y2 - dim.y1) / PIXELS_PER_METER)
            .toFixed(2)
            .replace('.', ',');
          return (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs py-1 border-b border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Medida real</span>
                <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                  {lenM} m
                </span>
              </div>
              <div>
                <label htmlFor="dim-custom-label" className="block text-[11px] text-slate-500 mb-1">
                  Texto personalizado (opcional)
                </label>
                <input
                  id="dim-custom-label"
                  type="text"
                  placeholder={`${lenM} m (automático)`}
                  value={dim.customLabel ?? ''}
                  onChange={(e) =>
                    updateItem('dimension', dim.id, {
                      customLabel: e.target.value || undefined,
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                  <label htmlFor="dim-offset-px">Afastamento da linha</label>
                  <span className="font-mono tabular-nums">{Math.round(dim.offsetPx)} px</span>
                </div>
                <input
                  id="dim-offset-px"
                  type="range"
                  min="-80"
                  max="80"
                  step="2"
                  value={dim.offsetPx}
                  onChange={(e) =>
                    updateItem('dimension', dim.id, { offsetPx: Number(e.target.value) })
                  }
                  className="w-full accent-[#EA580C]"
                />
              </div>
              <LayerOrderControls onChangeLayer={onChangeLayer} />
            </div>
          );
        })()}
    </div>
  );
}
