import { useMemo, useState } from 'react';
import { CATEGORY_LABELS, SYMBOL_CATALOG } from '../../constants/symbolCatalog';
import type { SymbolCategory, SymbolMeta } from '../../types/project';

interface CatalogEntry extends SymbolMeta {
  type: string;
}

interface LeftSidebarProps {
  openMobile: boolean;
  hiddenDesktop: boolean;
  onCloseMobile: () => void;
  onAddSymbol: (type: string) => void;
  onClear: () => void;
  onLoadExample: () => void;
}

export function LeftSidebar({
  openMobile,
  hiddenDesktop,
  onCloseMobile,
  onAddSymbol,
  onClear,
  onLoadExample,
}: LeftSidebarProps) {
  const [search, setSearch] = useState('');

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
      <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Simbologia NBR
        </h2>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline">
            Arraste ou clique
          </span>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onCloseMobile}
            className="lg:hidden p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            ✕
          </button>
        </div>
      </div>

      <div className="p-2 border-b border-slate-200 dark:border-slate-800">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filtrar símbolos (ex.: paralelo, TUE, QGLF)..."
          className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C] select-text"
        />
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
        {groupedEntries.length === 0 ? (
          <div className="py-8 px-3 text-center space-y-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Nenhum símbolo encontrado para &ldquo;{search.trim()}&rdquo;
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tente buscar pelo código NBR, categoria ou nome do componente.
            </p>
            <button
              type="button"
              onClick={() => setSearch('')}
              className="mt-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition"
            >
              Limpar filtro
            </button>
          </div>
        ) : (
          groupedEntries.map(([category, items]) => (
            <div key={category}>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5 px-1">
                {CATEGORY_LABELS[category as SymbolCategory] ?? category}
              </h3>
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
                    className="p-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-[#EA580C] hover:bg-[#EA580C]/5 text-left transition flex flex-col gap-1"
                  >
                    <span className="text-[11px] font-semibold leading-snug line-clamp-2 text-slate-700 dark:text-slate-200">
                      {item.name}
                    </span>
                    {item.defaultPower > 0 ? (
                      <span className="font-mono text-[11px] text-[#C2410C] dark:text-[#FB923C]">
                        {item.defaultPower} VA
                      </span>
                    ) : (
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {item.defaultCircuit || 'NBR'}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="p-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            onClear();
            if (window.innerWidth < 1024) onCloseMobile();
          }}
          className="flex-1 min-w-0 py-1.5 px-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/30 hover:bg-rose-100 text-rose-600 dark:text-rose-400 text-[11px] font-semibold flex items-center justify-center gap-1 transition"
        >
          <span className="truncate">Limpar</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onLoadExample();
            if (window.innerWidth < 1024) onCloseMobile();
          }}
          className="flex-1 min-w-0 py-1.5 px-2 rounded-lg border border-[#FED7AA] dark:border-[#7C2D12] bg-[#FFF7ED] dark:bg-[#431407]/40 hover:bg-[#FFEDD5] text-[#9A3412] dark:text-[#FB923C] text-[11px] font-semibold flex items-center justify-center gap-1 transition"
        >
          <span className="truncate">Carregar Exemplo</span>
        </button>
      </div>
    </aside>
  );
}
