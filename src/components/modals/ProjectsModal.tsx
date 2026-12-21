import { useMemo, useState } from 'react';
import { createDefaultExampleProject } from '../../constants/exampleProject';
import { useProject } from '../../context/ProjectContext';
import type { ProjectDocument } from '../../types/project';
import { getProjectFloors } from '../../utils/floors';
import { formatShortProjectDate } from '../../utils/projectStorage';
import { computeScheduleAndBom } from '../../utils/schedule';
import { CopyIcon, PencilIcon, SearchIcon, TrashIcon } from '../common/Icons';
import { Modal } from '../common/Modal';

interface ProjectsModalProps {
  open: boolean;
  onClose: () => void;
  onProjectActivated?: () => void;
  showToast: (msg: string) => void;
}

function ProjectBlueprintThumbnail({ doc, id }: { doc: ProjectDocument; id: string }) {
  const { walls, conduits, symbols } = doc;
  const hasGeometry = walls.length > 0 || conduits.length > 0 || symbols.length > 0;
  const patternId = `thumb-grid-${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

  if (!hasGeometry) {
    return (
      <div
        aria-hidden="true"
        className="w-[72px] h-[50px] shrink-0 rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950 overflow-hidden"
      >
        <svg viewBox="0 0 72 50" className="w-full h-full block">
          <defs>
            <pattern id={patternId} width="10" height="10" patternUnits="userSpaceOnUse">
              <path
                d="M 10 0 L 0 0 0 10"
                fill="none"
                stroke="currentColor"
                strokeWidth="0.6"
                className="text-slate-200 dark:text-slate-800"
              />
            </pattern>
          </defs>
          <rect width="72" height="50" fill={`url(#${patternId})`} />
        </svg>
      </div>
    );
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const expand = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  for (const w of walls) {
    expand(w.x1, w.y1);
    expand(w.x2, w.y2);
  }
  for (const c of conduits) {
    expand(c.x1, c.y1);
    expand(c.cx, c.cy);
    expand(c.x2, c.y2);
  }
  for (const s of symbols) {
    expand(s.x, s.y);
  }

  const rawW = Math.max(60, maxX - minX);
  const rawH = Math.max(40, maxY - minY);
  const pad = Math.max(rawW, rawH) * 0.12;
  const vx = minX - pad;
  const vy = minY - pad;
  const vw = rawW + pad * 2;
  const vh = rawH + pad * 2;
  const strokeUnit = Math.max(vw, vh) / 72;

  return (
    <div
      aria-hidden="true"
      className="w-[72px] h-[50px] shrink-0 rounded-md border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-950 overflow-hidden"
    >
      <svg
        viewBox={`${vx} ${vy} ${vw} ${vh}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full block"
      >
        {walls.map((w) => (
          <line
            key={w.id}
            x1={w.x1}
            y1={w.y1}
            x2={w.x2}
            y2={w.y2}
            stroke="currentColor"
            strokeWidth={Math.max(1.5, strokeUnit * 1.4)}
            strokeLinecap="square"
            className="text-slate-800 dark:text-slate-200"
          />
        ))}
        {conduits.map((c) => (
          <path
            key={c.id}
            d={`M ${c.x1} ${c.y1} Q ${c.cx} ${c.cy} ${c.x2} ${c.y2}`}
            fill="none"
            stroke="#0284c7"
            strokeWidth={Math.max(0.9, strokeUnit * 0.8)}
            className="dark:stroke-[#38bdf8]"
          />
        ))}
        {symbols.map((s) => (
          <circle
            key={s.id}
            cx={s.x}
            cy={s.y}
            r={Math.max(1.2, strokeUnit * 0.9)}
            fill="currentColor"
            className="text-slate-600 dark:text-slate-300"
          />
        ))}
      </svg>
    </div>
  );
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

  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) => p.name.toLowerCase().includes(q));
  }, [projects, query]);

  const handleOpen = (id: string) => {
    if (id === activeProjectId) return;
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
      setConfirmDeleteId(null);
      onProjectActivated?.();
      showToast('Projeto duplicado');
    }
  };

  const handleConfirmDelete = (id: string) => {
    const wasActive = id === activeProjectId;
    const deleted = deleteProject(id);
    setConfirmDeleteId(null);
    if (deleted) {
      if (wasActive) onProjectActivated?.();
      showToast('Projeto excluído');
    }
  };

  const startRename = (id: string, currentName: string) => {
    setConfirmDeleteId(null);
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
    <Modal open={open} onClose={onClose} title="Meus Projetos" maxWidthClass="max-w-xl">
      <div className="space-y-3.5">
        {/* Compact toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[160px]">
            <SearchIcon className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Buscar projeto"
              placeholder="Buscar projeto..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#EA580C] select-text transition"
            />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCreateExample}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer transition"
            >
              Usar exemplo
            </button>
            <button
              type="button"
              onClick={handleCreateBlank}
              className="px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold cursor-pointer transition"
            >
              + Novo projeto
            </button>
          </div>
        </div>

        {/* Continuous 1px-divided project list */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
          {filteredProjects.length === 0 ? (
            <div className="py-10 px-4 text-center">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Nenhum projeto encontrado para &ldquo;{query.trim()}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="mt-2 text-[11px] font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline cursor-pointer"
              >
                Limpar busca
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[54vh] overflow-y-auto">
              {filteredProjects.map((project) => {
                const isActive = project.id === activeProjectId;
                const isEditing = editingId === project.id;
                const isConfirmingDelete = confirmDeleteId === project.id;

                const floors = getProjectFloors(project.doc);
                const schedule = computeScheduleAndBom(project.doc, 'all');
                const circuitCount = Object.keys(schedule.circuits).length;
                const totalElements = floors.reduce(
                  (sum, f) => sum + f.symbols.length + f.walls.length + f.conduits.length,
                  0
                );

                const metaParts: string[] = [];
                if (totalElements === 0) {
                  metaParts.push('0 VA', 'Em branco');
                } else {
                  metaParts.push(`${schedule.totalVA.toLocaleString('pt-BR')} VA`);
                  metaParts.push(
                    circuitCount === 1 ? '1 circuito' : `${circuitCount} circuitos`
                  );
                }
                if (floors.length > 1) {
                  metaParts.push(`${floors.length} pav.`);
                }
                metaParts.push(formatShortProjectDate(project.updatedAt));

                return (
                  <li
                    key={project.id}
                    onClick={() => {
                      if (!isEditing && !isConfirmingDelete && !isActive) {
                        handleOpen(project.id);
                      }
                    }}
                    className={`group px-3.5 py-2.5 flex items-center gap-3 border-l-[3px] transition ${
                      isActive
                        ? 'border-l-[#EA580C] bg-[#FFF7ED]/70 dark:bg-[#EA580C]/10'
                        : 'border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer'
                    }`}
                  >
                    <ProjectBlueprintThumbnail doc={project.doc} id={project.id} />

                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            saveRename(project.id);
                          }}
                          onClick={(e) => e.stopPropagation()}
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
                            className="flex-1 min-w-0 px-2 py-1 text-xs font-semibold rounded-md bg-white dark:bg-slate-900 border border-[#EA580C] outline-none select-text"
                          />
                          <button
                            type="submit"
                            className="px-2 py-1 rounded-md bg-[#EA580C] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Salvar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-medium cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-[13px] text-slate-900 dark:text-slate-100 truncate">
                            {project.name}
                          </span>
                          {isActive && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#C2410C] dark:text-[#FB923C] shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C]" />
                              Aberto
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {metaParts.map((part, idx) => (
                          <span key={idx} className="inline-flex items-center gap-1.5">
                            {idx > 0 && (
                              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                                |
                              </span>
                            )}
                            <span>{part}</span>
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Right-side icon actions or inline delete confirmation */}
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-0.5 shrink-0"
                    >
                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleConfirmDelete(project.id)}
                            className="px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer transition"
                          >
                            Excluir
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-medium cursor-pointer transition"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            title="Renomear projeto"
                            aria-label={`Renomear ${project.name}`}
                            onClick={() => startRename(project.id, project.name)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 cursor-pointer transition"
                          >
                            <PencilIcon />
                          </button>
                          <button
                            type="button"
                            title="Duplicar projeto"
                            aria-label={`Duplicar ${project.name}`}
                            onClick={() => handleDuplicate(project.id)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 cursor-pointer transition"
                          >
                            <CopyIcon />
                          </button>
                          <button
                            type="button"
                            disabled={projects.length <= 1}
                            title={
                              projects.length <= 1
                                ? 'Mantenha ao menos um projeto salvo'
                                : 'Excluir projeto'
                            }
                            aria-label={`Excluir ${project.name}`}
                            onClick={() => setConfirmDeleteId(project.id)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-400 cursor-pointer transition"
                          >
                            <TrashIcon className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
