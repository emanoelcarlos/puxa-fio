import { useEffect, useState, type ChangeEvent } from 'react';
import { EMPTY_PROJECT_STATE } from '../../constants/editor';
import { useProject } from '../../context/ProjectContext';
import type { EditorTool } from '../../types/editor';
import { BrandLogo } from '../common/BrandLogo';
import {
  AreaToolIcon,
  ConduitToolIcon,
  ExportIcon,
  FitScreenIcon,
  ImageIcon,
  ImportIcon,
  LeftPanelIcon,
  PanToolIcon,
  RedoIcon,
  RightPanelIcon,
  RulerToolIcon,
  SelectToolIcon,
  SettingsIcon,
  TextToolIcon,
  UndoIcon,
  WallToolIcon,
} from '../common/Icons';

interface HeaderProps {
  tool: EditorTool;
  setTool: (tool: EditorTool) => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onFitToScreen: () => void;
  onOpenExport: () => void;
  onOpenSettings: () => void;
  onTriggerImage: () => void;
  onImportJson: (e: ChangeEvent<HTMLInputElement>) => void;
}

export function Header({
  tool,
  setTool,
  onToggleLeft,
  onToggleRight,
  onFitToScreen,
  onOpenExport,
  onOpenSettings,
  onTriggerImage,
  onImportJson,
}: HeaderProps) {
  const { doc, commit, undo, redo, canUndo, canRedo } = useProject();
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(doc.projectName);

  useEffect(() => {
    if (!editingName) setDraftName(doc.projectName);
  }, [doc.projectName, editingName]);

  const finishEdit = () => {
    const clean = draftName.trim() || EMPTY_PROJECT_STATE.projectName;
    if (clean !== doc.projectName) {
      commit((d) => ({ ...d, projectName: clean }));
    }
    setEditingName(false);
  };

  const toolClass = (id: EditorTool) =>
    `px-2 py-1 rounded-lg text-xs flex items-center gap-1.5 shrink-0 whitespace-nowrap transition ${
      tool === id
        ? 'font-semibold bg-[#EA580C]/15 text-[#C2410C] dark:text-[#FB923C]'
        : 'font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
    }`;

  return (
    <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-2 sm:px-3 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 z-30 shadow-sm select-none">
      {/* Brand & Project Name */}
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
        <button
          type="button"
          onClick={onToggleLeft}
          title="Toggle NBR symbol catalog"
          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0 transition"
        >
          <LeftPanelIcon />
        </button>
        <div className="flex items-center gap-2 shrink-0">
          <BrandLogo size={32} />
          <div className="flex items-center gap-1.5 truncate">
            <h1 className="font-display font-bold text-sm sm:text-base tracking-tight shrink-0 leading-none text-slate-800 dark:text-white">
              Puxa<span className="text-[#EA580C]">Fio</span>
            </h1>
            <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
            {editingName ? (
              <input
                autoFocus
                type="text"
                aria-label="Project name"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={finishEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') finishEdit();
                  if (e.key === 'Escape') setEditingName(false);
                }}
                className="text-xs sm:text-sm font-semibold bg-slate-100 dark:bg-slate-800 border border-[#EA580C] rounded px-1.5 py-0.5 outline-none max-w-[140px] sm:max-w-[200px] select-text"
              />
            ) : (
              <span
                onClick={() => setEditingName(true)}
                title="Click to rename project"
                className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-[#C2410C] dark:hover:text-[#FB923C] cursor-pointer truncate max-w-[90px] sm:max-w-[170px] xl:max-w-[220px] px-1 py-0.5 rounded hover:bg-[#FFF7ED] dark:hover:bg-slate-800 transition"
              >
                {doc.projectName}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Drawing Tools */}
      <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200/70 dark:border-slate-700/70 overflow-x-auto min-w-0">
        <button type="button" onClick={() => setTool('select')} title="Select, move, or edit elements (Shortcut: V)" className={toolClass('select')}>
          <SelectToolIcon />
          <span className="hidden xl:inline">Select</span>
        </button>
        <button type="button" onClick={() => setTool('pan')} title="Pan the drawing canvas (Shortcut: Space)" className={toolClass('pan')}>
          <PanToolIcon />
          <span className="hidden xl:inline">Pan</span>
        </button>
        <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-0.5 shrink-0" />
        <button type="button" onClick={() => setTool('wall')} title="Draw walls and partitions (Shortcut: W)" className={toolClass('wall')}>
          <WallToolIcon />
          <span className="hidden md:inline">Wall</span>
        </button>
        <button type="button" onClick={() => setTool('conduit')} title="Route conduits between electrical points (Shortcut: E)" className={toolClass('conduit')}>
          <ConduitToolIcon />
          <span className="hidden md:inline">Conduit</span>
        </button>
        <button type="button" onClick={() => setTool('text')} title="Add room label (Shortcut: T)" className={toolClass('text')}>
          <TextToolIcon />
          <span className="hidden lg:inline">Room</span>
        </button>
        <button type="button" onClick={() => setTool('ruler')} title="Measure linear distance in meters (Shortcut: M)" className={toolClass('ruler')}>
          <RulerToolIcon />
          <span className="hidden lg:inline">Ruler</span>
        </button>
        <button type="button" onClick={() => setTool('area')} title="Measure area in m² (Shortcut: A)" className={toolClass('area')}>
          <AreaToolIcon />
          <span className="hidden lg:inline">Area</span>
        </button>
        <div className="hidden sm:block h-4 w-px bg-slate-300 dark:bg-slate-700 mx-0.5 shrink-0" />
        <button
          type="button"
          onClick={onTriggerImage}
          title="Import floor plan reference image"
          className="hidden sm:flex px-2 py-1 rounded-lg text-xs font-medium items-center gap-1.5 shrink-0 whitespace-nowrap text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition"
        >
          <ImageIcon />
          <span className="hidden xl:inline">Image</span>
        </button>
      </div>

      {/* Quick Actions */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        <button
          type="button"
          onClick={undo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-35 transition"
        >
          <UndoIcon />
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={!canRedo}
          title="Redo (Ctrl+Y)"
          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-35 transition"
        >
          <RedoIcon />
        </button>
        <div className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-slate-800 mx-0.5" />
        <label
          title="Open a saved project file (.JSON)"
          className="p-2 sm:px-3 sm:py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition"
        >
          <ImportIcon />
          <span className="hidden sm:inline">Import Project</span>
          <input type="file" accept=".json" onChange={onImportJson} className="hidden" />
        </label>
        <button
          type="button"
          onClick={onOpenExport}
          title="Download plan as image (PNG/SVG) or project JSON"
          className="p-2 sm:px-3 sm:py-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-xs flex items-center gap-1.5 shadow-sm transition"
        >
          <ExportIcon />
          <span className="hidden sm:inline">Export</span>
        </button>
        <button
          type="button"
          onClick={onFitToScreen}
          title="Fit floor plan to screen"
          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
        >
          <FitScreenIcon />
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          title="Editor Settings"
          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
        >
          <SettingsIcon />
        </button>
        <button
          type="button"
          onClick={onToggleRight}
          title="Toggle properties and bill of materials"
          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0 transition"
        >
          <RightPanelIcon />
        </button>
      </div>
    </header>
  );
}
