import { useEffect, useState, type ChangeEvent } from 'react';
import { EMPTY_PROJECT_STATE } from '../../constants/editor';
import { useProject } from '../../context/ProjectContext';
import type { EditorTool } from '../../types/editor';
import { BrandLogo } from '../common/BrandLogo';
import {
  AreaToolIcon,
  ConduitToolIcon,
  ExportIcon,
  FolderIcon,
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
  onOpenProjects?: () => void;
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
  onOpenProjects,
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
    `px-2 py-1.5 sm:py-1 rounded-lg text-xs flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap transition ${
      tool === id
        ? 'font-semibold bg-[#EA580C]/15 text-[#C2410C] dark:text-[#FB923C]'
        : 'font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
    }`;

  return (
    <header className="min-h-14 xl:h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-2 sm:px-3 py-1.5 xl:py-0 flex flex-wrap xl:flex-nowrap items-center justify-between gap-x-1.5 gap-y-1.5 sm:gap-x-2 shrink-0 z-30 shadow-sm select-none">
      {/* Brand & Project Name */}
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink">
        <button
          type="button"
          onClick={onToggleLeft}
          title="Alternar catálogo de símbolos NBR"
          className="p-1.5 sm:p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0 transition"
        >
          <LeftPanelIcon />
        </button>
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <BrandLogo size={28} />
          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className="font-display font-bold text-sm sm:text-base tracking-tight shrink-0 leading-none text-slate-800 dark:text-white">
              Puxa<span className="text-[#EA580C]">Fio</span>
            </h1>
            <span className="text-slate-300 dark:text-slate-700 hidden sm:inline shrink-0">/</span>
            {editingName ? (
              <input
                autoFocus
                type="text"
                aria-label="Nome do projeto"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={finishEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') finishEdit();
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setEditingName(false);
                  }
                }}
                className="text-xs sm:text-sm font-semibold bg-slate-100 dark:bg-slate-800 border border-[#EA580C] rounded px-1.5 py-0.5 outline-none max-w-[150px] sm:max-w-[180px] 2xl:max-w-[220px] select-text"
              />
            ) : (
              <span
                onClick={() => setEditingName(true)}
                title="Clique para renomear o projeto"
                className="hidden sm:inline-block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-[#C2410C] dark:hover:text-[#FB923C] cursor-pointer truncate max-w-[150px] md:max-w-[190px] xl:max-w-[140px] 2xl:max-w-[210px] px-1 py-0.5 rounded hover:bg-[#FFF7ED] dark:hover:bg-slate-800 transition"
              >
                {doc.projectName}
              </span>
            )}
            {onOpenProjects && (
              <button
                type="button"
                onClick={onOpenProjects}
                title="Meus Projetos (criar, duplicar ou alternar)"
                aria-label="Meus Projetos"
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0 cursor-pointer transition"
              >
                <FolderIcon className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Drawing Tools */}
      <div className="order-3 w-full xl:order-none xl:w-auto flex items-center justify-between sm:justify-start gap-0.5 sm:gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto min-w-0">
        <button
          type="button"
          onClick={() => setTool('select')}
          title="Selecionar, mover ou editar elementos (Atalho: S)"
          className={toolClass('select')}
        >
          <SelectToolIcon />
          <span className="hidden sm:inline xl:hidden 2xl:inline">Selecionar</span>
        </button>
        <button
          type="button"
          onClick={() => setTool('pan')}
          title="Mover elementos ou arrastar o fundo para mover a tela (Atalho: M ou segurar Espaço)"
          className={toolClass('pan')}
        >
          <PanToolIcon />
          <span className="hidden sm:inline xl:hidden 2xl:inline">Mover</span>
        </button>
        <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-0.5 shrink-0" />
        <button
          type="button"
          onClick={() => setTool('wall')}
          title="Desenhar paredes e divisórias (Atalho: P)"
          className={toolClass('wall')}
        >
          <WallToolIcon />
          <span className="hidden sm:inline">Parede</span>
        </button>
        <button
          type="button"
          onClick={() => setTool('conduit')}
          title="Traçar eletrodutos entre pontos elétricos (Atalho: E)"
          className={toolClass('conduit')}
        >
          <ConduitToolIcon />
          <span className="hidden sm:inline">Eletroduto</span>
        </button>
        <button
          type="button"
          onClick={() => setTool('text')}
          title="Inserir rótulo de cômodo (Atalho: C)"
          className={toolClass('text')}
        >
          <TextToolIcon />
          <span className="hidden sm:inline">Cômodo</span>
        </button>
        <button
          type="button"
          onClick={() => setTool('ruler')}
          title="Medir distância linear em metros (Atalho: R)"
          className={toolClass('ruler')}
        >
          <RulerToolIcon />
          <span className="hidden md:inline">Régua</span>
        </button>
        <button
          type="button"
          onClick={() => setTool('area')}
          title="Medir área em m² (Atalho: A)"
          className={toolClass('area')}
        >
          <AreaToolIcon />
          <span className="hidden md:inline">Área</span>
        </button>
        <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-0.5 shrink-0" />
        <button
          type="button"
          onClick={onTriggerImage}
          title="Importar planta de referência (Imagem ou PDF — Atalho: I)"
          className="flex px-2 py-1.5 sm:py-1 rounded-lg text-xs font-medium items-center justify-center gap-1.5 shrink-0 whitespace-nowrap text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition"
        >
          <ImageIcon />
          <span className="hidden sm:inline xl:hidden 2xl:inline">Planta</span>
        </button>
      </div>

      {/* Quick Actions */}
      <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
        <button
          type="button"
          onClick={undo}
          disabled={!canUndo}
          title="Desfazer (Ctrl+Z)"
          className="p-1.5 sm:p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-35 transition"
        >
          <UndoIcon />
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={!canRedo}
          title="Refazer (Ctrl+Y)"
          className="p-1.5 sm:p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-35 transition"
        >
          <RedoIcon />
        </button>
        <div className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-slate-800 mx-0.5" />
        <label
          title="Abrir projeto salvo (.JSON) ou importar paredes (.DXF)"
          className="p-1.5 sm:p-2 md:px-2.5 md:py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition"
        >
          <ImportIcon />
          <span className="hidden md:inline">Importar</span>
          <input type="file" accept=".json,.dxf" onChange={onImportJson} className="hidden" />
        </label>
        <button
          type="button"
          onClick={onOpenExport}
          title="Baixar planta como imagem (PNG/SVG) ou projeto JSON"
          className="p-1.5 sm:p-2 md:px-2.5 md:py-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-xs flex items-center gap-1.5 shadow-sm transition"
        >
          <ExportIcon />
          <span className="hidden md:inline">Exportar</span>
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          title="Configurações do editor"
          className="p-1.5 sm:p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
        >
          <SettingsIcon />
        </button>
        <button
          type="button"
          onClick={onToggleRight}
          title="Alternar propriedades e lista de materiais"
          className="p-1.5 sm:p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0 transition"
        >
          <RightPanelIcon />
        </button>
      </div>
    </header>
  );
}
