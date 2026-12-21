import { useMemo, useState } from 'react';
import { CATEGORY_LABELS, SYMBOL_CATALOG } from '../../constants/symbolCatalog';
import type { SymbolCategory, SymbolMeta } from '../../types/project';
import { normalizeSymbol } from '../../utils/normalize';
import { renderSymbolSvgShape } from '../../utils/svgSymbols';
import { CloseIcon, SearchIcon, TrashIcon } from '../common/Icons';

interface CatalogEntry extends SymbolMeta {
  type: string;
}

interface LeftSidebarProps {
  openMobile: boolean;
  hiddenDesktop: boolean;
  onCloseMobile: () => void;
  onAddSymbol: (type: string) => void;
  onClear: () => void;
  onLoadExample?: () => void;
}

function getPreviewBox(type: string): { viewBox: string; scale: number } {
  switch (type) {
    case 'door':
      return { viewBox: '-6 -26 34 32', scale: 2.2 };
    case 'window':
      return { viewBox: '-22 -14 44 28', scale: 2.2 };
    case 'light_wall':
      return { viewBox: '-4 -14 34 28', scale: 1 };
    case 'light_tubular':
    case 'light_tubular_emb':
    case 'light_emergency':
      return { viewBox: '-22 -14 44 28', scale: 1 };
    case 'qdc':
    case 'qdc_aparente':
    case 'qglf_embutido':
    case 'qglf_aparente':
    case 'meter_kwh':
      return { viewBox: '-20 -14 40 28', scale: 1 };
    case 'outlet_double':
      return { viewBox: '-16 -36 32 40', scale: 1 };
    case 'outlet_triple':
      return { viewBox: '-20 -48 40 52', scale: 1 };
    case 'outlet_low':
    case 'outlet_mid':
    case 'outlet_high':
    case 'outlet_floor':
    case 'outlet_tue':
    case 'ac_point':
    case 'internet_point':
    case 'tv_point':
    case 'tel_ext':
    case 'tel_int':
      return { viewBox: '-16 -24 32 28', scale: 1 };
    case 'switch_outlet':
      return { viewBox: '-16 -26 32 36', scale: 1 };
    case 'switch_simple':
    case 'switch_bipolar':
    case 'switch_parallel':
    case 'switch_inter':
    case 'switch_double':
    case 'switch_triple':
    case 'dimmer':
    case 'push_minuteria':
    case 'push_bell':
    case 'push_bell_floor':
    case 'sensor_presence':
      return { viewBox: '-16 -19 32 24', scale: 1 };
    default:
      return { viewBox: '-18 -18 36 36', scale: 1 };
  }
}

function SymbolCatalogPreview({ type }: { type: string }) {
  const { viewBox, scale } = getPreviewBox(type);
  const markup = useMemo(() => {
    const sym = normalizeSymbol({ id: `cat_${type}`, type, x: 0, y: 0, scale: 1 });
    return renderSymbolSvgShape(sym, scale, 'currentColor', 'var(--symbol-bg)');
  }, [type, scale]);

  return (
    <svg
      aria-hidden="true"
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid meet"
      className="w-9 h-7 text-slate-800 dark:text-slate-100 shrink-0"
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}

export function LeftSidebar({
  openMobile,
  hiddenDesktop,
  onCloseMobile,
  onAddSymbol,
  onClear,
}: LeftSidebarProps) {
  const [search, setSearch] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const grouped = useMemo(() => {
    const query = search.trim().toLowerCase();
    const acc: Record<string, CatalogEntry[]> = {};

    Object.entries(SYMBOL_CATALOG).forEach(([type, meta]) => {
      const categoryLabel = CATEGORY_LABELS[meta.category] || meta.category;
      if (
        query &&
        !meta.name.toLowerCase().includes(query) &&
        !meta.category.toLowerCase().includes(query) &&
        !categoryLabel.toLowerCase().includes(query) &&
        !type.toLowerCase().includes(query)
      ) {
        return;
      }
      if (!acc[meta.category]) acc[meta.category] = [];
      acc[meta.category].push({ type, ...meta });
    });

    return acc;
  }, [search]);

  const groupedEntries = Object.entries(grouped);

  return (
    <aside
      className={`absolute lg:static inset-y-0 left-0 w-72 max-w-[85vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col shrink-0 z-30 lg:z-10 overflow-hidden shadow-2xl lg:shadow-none transition-transform duration-200 select-none ${
        openMobile ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
      } ${hiddenDesktop ? 'lg:hidden' : ''}`}
    >
      <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div>
          <h2 className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-tight">
            Simbologia NBR
          </h2>
          <p className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
            NBR 5444 | Arraste ou clique
          </p>
        </div>
        <button
          type="button"
          aria-label="Fechar"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <CloseIcon />
        </button>
      </div>

      <div className="p-2 border-b border-slate-200 dark:border-slate-800">
        <div className="relative">
          <SearchIcon className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar símbolo (ex.: paralelo, TUE)..."
            className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C] select-text transition"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-5">
        {groupedEntries.length === 0 ? (
          <div className="py-8 px-3 text-center space-y-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Nenhum símbolo encontrado para &ldquo;{search.trim()}&rdquo;
            </p>
            <button
              type="button"
              onClick={() => setSearch('')}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition"
            >
              Limpar filtro
            </button>
          </div>
        ) : (
          groupedEntries.map(([category, items]) => (
            <section key={category}>
              <div className="flex items-center justify-between gap-2 pb-1.5 mb-2 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-900 dark:text-slate-100 border-l-2 border-[#EA580C] pl-2 leading-none py-0.5">
                  {CATEGORY_LABELS[category as SymbolCategory] ?? category}
                </h3>
                <span className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                  {items.length}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {items.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', item.type)}
                    onClick={() => {
                      onAddSymbol(item.type);
                      if (window.innerWidth < 1024) onCloseMobile();
                    }}
                    title={item.name}
                    className="group p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#EA580C] hover:bg-[#FFF7ED]/50 dark:hover:bg-[#EA580C]/10 text-center transition flex flex-col items-center gap-1"
                  >
                    <div className="h-8 flex items-center justify-center">
                      <SymbolCatalogPreview type={item.type} />
                    </div>
                    <span className="text-[11px] font-medium leading-tight line-clamp-2 text-slate-700 dark:text-slate-200">
                      {item.name}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500 group-hover:text-[#C2410C] dark:group-hover:text-[#FB923C] transition">
                      {item.defaultPower > 0 ? `${item.defaultPower} VA` : item.defaultCircuit || 'NBR'}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))
        )}
      </div>

      <div className="p-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
        {confirmClear ? (
          <div className="flex items-center justify-between gap-1.5 px-1">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
              Limpar pavimento?
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setConfirmClear(false);
                  onClear();
                  if (window.innerWidth < 1024) onCloseMobile();
                }}
                className="px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold transition"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-medium transition"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="w-full py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-800 hover:bg-rose-50/70 dark:hover:bg-rose-950/30 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 text-[11px] font-medium flex items-center justify-center gap-1.5 transition"
          >
            <TrashIcon className="w-3.5 h-3.5" />
            <span>Limpar planta</span>
          </button>
        )}
      </div>
    </aside>
  );
}
