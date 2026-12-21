import { useState } from 'react';
import { useProject } from '../../context/ProjectContext';
import { getActiveFloorId, getProjectFloors } from '../../utils/floors';
import { CloseIcon } from '../common/Icons';

interface FloorTabsBarProps {
  onFloorChanged?: () => void;
  showToast?: (msg: string) => void;
}

export function FloorTabsBar({ onFloorChanged, showToast }: FloorTabsBarProps) {
  const { doc, switchFloor, addFloor, renameFloor, deleteFloor } = useProject();
  const floors = getProjectFloors(doc);
  const activeFloorId = getActiveFloorId(doc);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const handleSelect = (id: string) => {
    if (id === activeFloorId) return;
    switchFloor(id);
    onFloorChanged?.();
  };

  const handleAdd = () => {
    addFloor();
    onFloorChanged?.();
    showToast?.('Novo pavimento adicionado');
  };

  const handleDelete = (id: string) => {
    if (floors.length <= 1) return;
    deleteFloor(id);
    onFloorChanged?.();
    showToast?.('Pavimento removido');
  };

  const startRename = (id: string, name: string) => {
    setEditingId(id);
    setDraftName(name);
  };

  const finishRename = (id: string) => {
    const clean = draftName.trim();
    if (clean) {
      renameFloor(id, clean);
    }
    setEditingId(null);
  };

  return (
    <div
      role="tablist"
      aria-label="Pavimentos do projeto"
      className="h-9 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-2 flex items-center gap-1 overflow-x-auto shrink-0"
    >
      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-1.5 shrink-0 hidden sm:inline">
        Pavimentos
      </span>
      {floors.map((floor) => {
        const isActive = floor.id === activeFloorId;
        const isEditing = editingId === floor.id;

        if (isEditing) {
          return (
            <form
              key={floor.id}
              onSubmit={(e) => {
                e.preventDefault();
                finishRename(floor.id);
              }}
              className="flex items-center shrink-0"
            >
              <input
                type="text"
                autoFocus
                aria-label="Nome do pavimento"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={() => finishRename(floor.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setEditingId(null);
                  }
                }}
                className="w-28 px-2 py-0.5 text-xs font-semibold rounded-md bg-slate-100 dark:bg-slate-800 border border-[#EA580C] outline-none select-text"
              />
            </form>
          );
        }

        return (
          <div
            key={floor.id}
            role="tab"
            aria-selected={isActive}
            className={`group flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs shrink-0 transition ${
              isActive
                ? 'bg-[#EA580C]/15 text-[#C2410C] dark:text-[#FB923C] font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
            }`}
          >
            <button
              type="button"
              onClick={() => handleSelect(floor.id)}
              onDoubleClick={() => startRename(floor.id, floor.name)}
              title="Clique para abrir; duplo clique para renomear"
              className="cursor-pointer whitespace-nowrap"
            >
              {floor.name}
            </button>
            {floors.length > 1 && (
              <button
                type="button"
                aria-label={`Remover pavimento ${floor.name}`}
                title="Remover pavimento"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(floor.id);
                }}
                className="ml-0.5 text-slate-400 hover:text-rose-500 cursor-pointer p-0.5 rounded"
              >
                <CloseIcon className="w-2.5 h-2.5" />
              </button>
            )}
          </div>
        );
      })}

      <button
        type="button"
        onClick={handleAdd}
        title="Adicionar novo pavimento ao projeto"
        className="px-2 py-1 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#C2410C] dark:hover:text-[#FB923C] hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer transition"
      >
        + Pavimento
      </button>
    </div>
  );
}
