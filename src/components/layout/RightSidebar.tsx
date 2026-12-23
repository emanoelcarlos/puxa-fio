import { useState } from 'react';
import type { AlignAction, FlipAxis, LayerDirection } from '../../types/editor';
import type { SelectionRef } from '../../types/project';
import { CloseIcon } from '../common/Icons';
import { PropertiesPanel } from '../sidebar/PropertiesPanel';
import { SchedulePanel } from '../sidebar/SchedulePanel';

type SidebarTab = 'props' | 'schedule';

interface RightSidebarProps {
  openMobile: boolean;
  hiddenDesktop: boolean;
  onCloseMobile: () => void;
  selectedItems: SelectionRef[];
  setSelectedItems: (items: SelectionRef[]) => void;
  highlightedCircuit: string | null;
  onToggleHighlightCircuit: (circuit: string | null) => void;
  onDeleteSelected: () => void;
  onFlipSelected: (axis: FlipAxis) => void;
  onAlignSelected: (action: AlignAction) => void;
  onGroup: () => void;
  onUngroup: () => void;
  onToggleLockSelected: () => void;
  onUnlockAll: () => void;
  onChangeLayer: (direction: LayerDirection) => void;
  calibratingImageId: string | null;
  onStartImageCalibration: (imageId: string) => void;
  onCancelImageCalibration: () => void;
  onOpenSingleLine?: () => void;
  onOpenBudget?: () => void;
  onOpenAbout: () => void;
  showToast: (msg: string) => void;
}

export function RightSidebar({
  openMobile,
  hiddenDesktop,
  onCloseMobile,
  selectedItems,
  setSelectedItems,
  highlightedCircuit,
  onToggleHighlightCircuit,
  onDeleteSelected,
  onFlipSelected,
  onAlignSelected,
  onGroup,
  onUngroup,
  onToggleLockSelected,
  onUnlockAll,
  onChangeLayer,
  calibratingImageId,
  onStartImageCalibration,
  onCancelImageCalibration,
  onOpenSingleLine,
  onOpenBudget,
  onOpenAbout,
  showToast,
}: RightSidebarProps) {
  const [tab, setTab] = useState<SidebarTab>('props');

  return (
    <aside
      className={`absolute lg:static inset-y-0 right-0 w-80 max-w-[88vw] bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col shrink-0 z-30 lg:z-10 overflow-hidden shadow-2xl lg:shadow-none transition-transform duration-200 ${
        openMobile ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
      } ${hiddenDesktop ? 'lg:hidden' : ''}`}
    >
      <div className="flex items-center border-b border-slate-200 dark:border-slate-800 p-1 bg-slate-50 dark:bg-slate-900/50 gap-1">
        <div className="grid grid-cols-2 flex-1 gap-1">
          <button
            type="button"
            onClick={() => setTab('props')}
            className={`py-1.5 text-xs font-semibold rounded-lg transition ${
              tab === 'props'
                ? 'bg-white dark:bg-slate-800 shadow-sm text-[#C2410C] dark:text-[#FB923C]'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Propriedades
          </button>
          <button
            type="button"
            onClick={() => setTab('schedule')}
            className={`py-1.5 text-xs font-semibold rounded-lg transition ${
              tab === 'schedule'
                ? 'bg-white dark:bg-slate-800 shadow-sm text-[#C2410C] dark:text-[#FB923C]'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Quadro de Cargas
          </button>
        </div>
        <button
          type="button"
          aria-label="Fechar"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
        >
          <CloseIcon />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {tab === 'props' ? (
          <div className="p-3.5">
            <PropertiesPanel
              selectedItems={selectedItems}
              onDeleteSelected={onDeleteSelected}
              onFlipSelected={onFlipSelected}
              onAlignSelected={onAlignSelected}
              onGroup={onGroup}
              onUngroup={onUngroup}
              onToggleLockSelected={onToggleLockSelected}
              onUnlockAll={onUnlockAll}
              onChangeLayer={onChangeLayer}
              calibratingImageId={calibratingImageId}
              onStartImageCalibration={onStartImageCalibration}
              onCancelImageCalibration={onCancelImageCalibration}
            />
          </div>
        ) : (
          <SchedulePanel
            setSelectedItems={setSelectedItems}
            highlightedCircuit={highlightedCircuit}
            onToggleHighlightCircuit={onToggleHighlightCircuit}
            onOpenSingleLine={onOpenSingleLine}
            onOpenBudget={onOpenBudget}
            showToast={showToast}
          />
        )}
      </div>

      <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 flex items-center justify-between shrink-0">
        <span className="font-display text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          Puxa<span className="text-[#EA580C]">Fio</span> NBR
        </span>
        <button
          type="button"
          onClick={onOpenAbout}
          className="text-[11px] font-medium text-slate-500 hover:text-[#C2410C] dark:hover:text-[#FB923C] hover:underline transition"
        >
          Aviso Legal
        </button>
      </div>
    </aside>
  );
}
