import { useState } from 'react';
import { createDefaultExampleProject } from '../../constants/exampleProject';
import { useProject } from '../../context/ProjectContext';
import { getProjectFloors } from '../../utils/floors';
import { formatProjectTimestamp } from '../../utils/projectStorage';
import { Modal } from '../common/Modal';

interface ProjectsModalProps {
  open: boolean;
  onClose: () => void;
  onProjectActivated?: () => void;
  showToast: (msg: string) => void;
}

export function ProjectsModal({
  open,
  onClose,
  onProjectActivated,
  showToast,
}: ProjectsModalProps) {
  const {
    projects,
    activeProjectId,
    selectProject,
    createProject,
    duplicateProject,
    renameProject,
    deleteProject,
  } = useProject();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const handleOpen = (id: string) => {
    selectProject(id);
    onProjectActivated?.();
    onClose();
    showToast('Projeto carregado');
  };

  const handleCreateBlank = () => {
    createProject(`Projeto ${projects.length + 1}`);
    onProjectActivated?.();
    onClose();
    showToast('Novo projeto criado');
  };

  const handleCreateExample = () => {
    const example = createDefaultExampleProject();
    createProject(`${example.projectName} (${projects.length + 1})`, example);
    onProjectActivated?.();
    onClose();
    showToast('Novo projeto de exemplo criado');
  };

  const handleDuplicate = (id: string) => {
    const newId = duplicateProject(id);
    if (newId) {
      onProjectActivated?.();
      showToast('Projeto duplicado');
    }
  };

  const handleDelete = (id: string) => {
    const wasActive = id === activeProjectId;
    const deleted = deleteProject(id);
    if (deleted) {
      if (wasActive) onProjectActivated?.();
      showToast('Projeto excluído');
    }
  };

  const startRename = (id: string, currentName: string) => {
    setEditingId(id);
    setDraftName(currentName);
  };

  const saveRename = (id: string) => {
    const clean = draftName.trim();
    if (clean) {
      renameProject(id, clean);
      showToast('Projeto renomeado');
    }
    setEditingId(null);
  };

  return (
    <Modal open={open} onClose={onClose} title="Meus Projetos" maxWidthClass="max-w-lg">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCreateBlank}
            className="flex-1 py-2 px-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold cursor-pointer transition"
          >
            + Novo Projeto em Branco
          </button>
          <button
            type="button"
            onClick={handleCreateExample}
            className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition"
          >
            + A partir do Exemplo
          </button>
        </div>

        <ul className="space-y-2 max-h-[55vh] overflow-y-auto pr-0.5">
          {projects.map((project) => {
            const isActive = project.id === activeProjectId;
            const isEditing = editingId === project.id;
            const floors = getProjectFloors(project.doc);
            const symbolCount = floors.reduce((sum, f) => sum + f.symbols.length, 0);
            const wallCount = floors.reduce((sum, f) => sum + f.walls.length, 0);

            return (
              <li
                key={project.id}
                className={`p-3 rounded-xl border transition ${
                  isActive
                    ? 'border-[#EA580C] bg-[#FFF7ED]/60 dark:bg-[#EA580C]/10'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          saveRename(project.id);
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          autoFocus
                          aria-label="Novo nome do projeto"
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              e.stopPropagation();
                              setEditingId(null);
                            }
                          }}
                          className="flex-1 min-w-0 px-2 py-1 text-xs font-semibold rounded-lg bg-white dark:bg-slate-900 border border-[#EA580C] outline-none select-text"
                        />
                        <button
                          type="submit"
                          className="px-2 py-1 rounded-lg bg-[#EA580C] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Salvar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-[11px] font-medium cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-xs text-slate-800 dark:text-slate-100 truncate">
                          {project.name}
                        </span>
                        {isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-[#EA580C]/15 text-[#C2410C] dark:text-[#FB923C] text-[10px] font-bold shrink-0">
                            Atual
                          </span>
                        )}
                      </div>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums">
                        Editado em {formatProjectTimestamp(project.updatedAt)}
                      </span>
                      <span>
                        {floors.length > 1 ? `${floors.length} pavimentos, ` : ''}
                        {symbolCount} {symbolCount === 1 ? 'símbolo' : 'símbolos'}, {wallCount}{' '}
                        {wallCount === 1 ? 'parede' : 'paredes'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap items-center gap-1.5">
                  {!isActive && (
                    <button
                      type="button"
                      onClick={() => handleOpen(project.id)}
                      className="px-2.5 py-1 rounded-lg bg-[#EA580C]/15 hover:bg-[#EA580C]/25 text-[#C2410C] dark:text-[#FB923C] text-[11px] font-semibold cursor-pointer transition"
                    >
                      Abrir
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startRename(project.id, project.name)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium cursor-pointer transition"
                  >
                    Renomear
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicate(project.id)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium cursor-pointer transition"
                  >
                    Duplicar
                  </button>
                  <button
                    type="button"
                    disabled={projects.length <= 1}
                    title={
                      projects.length <= 1
                        ? 'Mantenha ao menos um projeto salvo'
                        : 'Excluir este projeto'
                    }
                    onClick={() => handleDelete(project.id)}
                    className="ml-auto px-2.5 py-1 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-medium cursor-pointer transition"
                  >
                    Excluir
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </Modal>
  );
}
