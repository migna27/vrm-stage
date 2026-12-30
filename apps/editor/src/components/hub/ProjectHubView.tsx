import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Archive,
  BookOpen,
  Box,
  Copy,
  Download,
  FolderOpen,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Swords,
  Trash2,
  Upload
} from "lucide-react";
import {
  validateProject,
  type ProjectGenre,
  type VRMStageProject
} from "@vrmstage/project-schema";
import {
  projectRepository,
  type SavedProjectSummary
} from "../../platform/ProjectRepository";
import { PlatformBridge } from "../../platform/PlatformBridge";
import { CreateProjectModal } from "./CreateProjectModal";
import type { AvailableUpdateInfo } from "../../platform/UpdaterService";

export interface ProjectHubViewProps {
  appVersion: string;
  availableUpdate: AvailableUpdateInfo | null;
  onOpenUpdates: () => void;
  onOpenProject: (project: VRMStageProject, assetBlobs?: Map<string, Blob>) => void;
}

const GENRE_META: Record<
  ProjectGenre,
  { label: string; badgeCls: string; coverBg: string; icon: React.ReactNode }
> = {
  vn_3d: {
    label: "VN 3D",
    badgeCls: "bg-amber-400/18 text-amber-200 ring-amber-400/40",
    coverBg: "from-[#2c2118] via-[#1c1a24] to-[#11131a]",
    icon: <BookOpen className="h-5 w-5 text-amber-300" aria-hidden="true" />
  },
  rpg_3d: {
    label: "RPG 3D",
    badgeCls: "bg-emerald-500/18 text-emerald-200 ring-emerald-400/40",
    coverBg: "from-[#122620] via-[#151e28] to-[#11131a]",
    icon: <Swords className="h-5 w-5 text-emerald-300" aria-hidden="true" />
  },
  blank: {
    label: "En blanco",
    badgeCls: "bg-sky-500/18 text-sky-200 ring-sky-400/40",
    coverBg: "from-[#162230] via-[#161922] to-[#11131a]",
    icon: <Box className="h-5 w-5 text-sky-300" aria-hidden="true" />
  }
};

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("es-ES", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return iso;
  }
}

export const ProjectHubView: React.FC<ProjectHubViewProps> = ({
  appVersion,
  availableUpdate,
  onOpenUpdates,
  onOpenProject
}) => {
  const [projects, setProjects] = useState<SavedProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [genreFilter, setGenreFilter] = useState<"all" | ProjectGenre>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [createGenre, setCreateGenre] = useState<ProjectGenre>("vn_3d");
  const [hubMessage, setHubMessage] = useState<string | null>(null);
  const [dragHover, setDragHover] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [deleteCandidate, setDeleteCandidate] = useState<SavedProjectSummary | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const refreshList = useCallback(async () => {
    const list = await projectRepository.listProjects();
    setProjects(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refreshList();
  }, [refreshList]);

  useEffect(() => {
    const dlg = deleteDialogRef.current;
    if (!dlg) return;
    if (deleteCandidate) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [deleteCandidate]);

  const handleOpenSaved = async (id: string) => {
    const loaded = await projectRepository.openProject(id);
    if (!loaded) {
      setHubMessage("No se encontró el proyecto solicitado.");
      return;
    }
    onOpenProject(loaded.record.project, loaded.assetBlobs);
  };

  const handleCreateProject = async (project: VRMStageProject) => {
    const summary = await projectRepository.saveProject(project, { assetBlobs: new Map() });
    await refreshList();
    onOpenProject(
      {
        ...project,
        meta: {
          ...project.meta,
          id: summary.id,
          createdAt: summary.createdAt,
          updatedAt: summary.updatedAt
        }
      },
      new Map()
    );
  };

  const handleImportJsonText = async (text: string) => {
    try {
      const parsed = JSON.parse(text) as VRMStageProject;
      const errors = validateProject(parsed).filter((i) => i.severity === "error");
      if (errors.length > 0) {
        setHubMessage(`Archivo inválido: ${errors[0].message}`);
        return;
      }
      const summary = await projectRepository.importProjectJson(parsed);
      await refreshList();
      setHubMessage(`Proyecto importado: ${summary.title}`);
    } catch (err) {
      setHubMessage(`Error al importar JSON: ${String(err)}`);
    }
  };

  const handleImportFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".zip")) {
      try {
        const imported = await PlatformBridge.importPortableProjectArchive(file);
        const summary = await projectRepository.importProjectJson(imported.project, {
          assetBlobs: imported.assetBlobs,
          thumbnailDataUrl: imported.thumbnailDataUrl
        });
        await refreshList();
        setHubMessage(
          `Respaldo portable importado: ${summary.title} (${imported.assetBlobs.size} recurso(s))`
        );
      } catch (err) {
        setHubMessage(`Error al importar archivo .vrmstage.zip: ${String(err)}`);
      }
      return;
    }
    if (lower.endsWith(".json")) {
      await handleImportJsonText(await file.text());
      return;
    }
    setHubMessage("Selecciona o arrastra un archivo .vrmproj.json o .vrmstage.zip.");
  };

  const handleImportClick = () => {
    importInputRef.current?.click();
  };

  const handleDuplicate = async (id: string) => {
    const dup = await projectRepository.duplicateProject(id);
    if (dup) {
      await refreshList();
      setHubMessage(`Proyecto duplicado: ${dup.title}`);
    }
  };

  const handleExportJson = async (id: string) => {
    const loaded = await projectRepository.openProject(id);
    if (!loaded) return;
    const saved = await PlatformBridge.saveProjectJson(loaded.record.project);
    setHubMessage(`Copia exportada: ${saved}`);
  };

  const handleExportPortable = async (id: string) => {
    const loaded = await projectRepository.openProject(id);
    if (!loaded) return;
    try {
      const { target, result } = await PlatformBridge.exportPortableProjectArchive(
        loaded.record.project,
        loaded.assetBlobs,
        loaded.record.thumbnailDataUrl
      );
      setHubMessage(
        `Respaldo portable exportado: ${target} (${result.assetCount} recurso(s)).`
      );
    } catch (err) {
      setHubMessage(`Error al exportar respaldo portable: ${String(err)}`);
    }
  };

  const handleRenameSubmit = async (id: string) => {
    const clean = renameDraft.trim();
    setRenamingId(null);
    if (!clean) return;
    await projectRepository.renameProject(id, clean);
    await refreshList();
    setHubMessage(`Proyecto renombrado a "${clean}".`);
  };

  const handleConfirmDelete = async () => {
    if (!deleteCandidate) return;
    const name = deleteCandidate.title;
    await projectRepository.deleteProject(deleteCandidate.id);
    setDeleteCandidate(null);
    await refreshList();
    setHubMessage(`Proyecto eliminado: ${name}`);
  };

  const filtered = projects.filter((p) => {
    if (genreFilter !== "all" && p.genre !== genreFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.author.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q)
    );
  });

  const openCreateWithGenre = (genre: ProjectGenre) => {
    setCreateGenre(genre);
    setCreateOpen(true);
  };

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden bg-[#0c0e13] text-slate-100"
      onDragOver={(e) => {
        e.preventDefault();
        setDragHover(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragHover(false);
      }}
      onDrop={async (e) => {
        e.preventDefault();
        setDragHover(false);
        const file = e.dataTransfer.files?.[0];
        if (!file) return;
        await handleImportFile(file);
      }}
    >
      <input
        ref={importInputRef}
        type="file"
        accept=".json,.zip"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          await handleImportFile(file);
          e.target.value = "";
        }}
      />

      {/* Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#222732] bg-[#11141c] px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-400/12">
            <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-slate-50">VRMStage</span>
              <span className="rounded bg-[#1e2330] px-1.5 py-px font-mono text-[9.5px] text-amber-300/90">
                ENGINE
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Motor 3D para Novelas Visuales y RPG
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenUpdates}
            className={`cursor-pointer rounded-md border px-2 py-1 font-mono text-[10.5px] transition ${
              availableUpdate?.available
                ? "border-amber-400/60 bg-amber-400/15 text-amber-200"
                : "border-[#272d3a] bg-[#171b24] text-slate-400 hover:text-slate-200"
            }`}
          >
            {availableUpdate?.available ? `↑ v${availableUpdate.version}` : `v${appVersion}`}
          </button>

          <button
            type="button"
            onClick={() => void handleImportClick()}
            className="studio-btn bg-[#181c26] py-1.5 text-xs"
          >
            <Upload className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            <span className="hidden sm:inline">Importar .json</span>
          </button>

          <button
            type="button"
            onClick={() => openCreateWithGenre("vn_3d")}
            className="engine-btn-accent py-1.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Nuevo proyecto</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="min-h-0 flex-1 overflow-y-auto px-6 py-7">
        <div className="mx-auto max-w-6xl space-y-6">
          {/* Status Notice */}
          {hubMessage && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-amber-950/25 px-3.5 py-2 text-xs text-amber-100">
              <span>{hubMessage}</span>
              <button
                type="button"
                aria-label="Cerrar aviso"
                onClick={() => setHubMessage(null)}
                className="cursor-pointer text-amber-300/80 hover:text-white"
              >
                ×
              </button>
            </div>
          )}

          {loading ? (
            <div className="py-20 text-center text-xs text-slate-500">
              Cargando biblioteca de proyectos...
            </div>
          ) : projects.length === 0 ? (
            /* Bespoke Clean Empty State (No demo project preloaded) */
            <div className="space-y-8 py-6">
              <div className="max-w-2xl space-y-2.5">
                <h1 className="text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
                  Tu mesa de dirección 3D está lista
                </h1>
                <p className="text-sm leading-relaxed text-slate-400">
                  Aún no tienes proyectos guardados. Crea una base limpia pensada para{" "}
                  <strong className="text-slate-200">Novela Visual 3D</strong>,{" "}
                  <strong className="text-slate-200">RPG 3D</strong> o un escenario en blanco,
                  o importa un archivo <code className="text-sky-300">.vrmproj.json</code>.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {(["vn_3d", "rpg_3d", "blank"] as ProjectGenre[]).map((g) => {
                  const meta = GENRE_META[g];
                  const heading =
                    g === "vn_3d"
                      ? "Novela Visual 3D"
                      : g === "rpg_3d"
                        ? "RPG 3D"
                        : "Proyecto en blanco";
                  const desc =
                    g === "vn_3d"
                      ? "Ideal para historias interactivas con cámaras, expresiones, lip-sync y cinemáticas."
                      : g === "rpg_3d"
                        ? "Explora en 3ª persona con NPCs con FSM, misiones y estadísticas base de RPG."
                        : "Un espacio limpio sin personajes ni guiones para diseñar desde cero.";
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => openCreateWithGenre(g)}
                      className={`group flex cursor-pointer flex-col justify-between gap-5 rounded-xl border border-[#262c39] bg-gradient-to-br ${meta.coverBg} p-5 text-left transition hover:border-amber-400/60`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-black/35">
                            {meta.icon}
                          </div>
                          <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ring-1 ${meta.badgeCls}`}>
                            {meta.label}
                          </span>
                        </div>
                        <div className="space-y-1">
                          <h2 className="text-sm font-bold text-slate-50 group-hover:text-amber-200">
                            {heading}
                          </h2>
                          <p className="text-xs leading-relaxed text-slate-400">{desc}</p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Crear {heading}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 border-t border-[#222732] pt-5 text-xs text-slate-400">
                <span>¿Ya tienes un proyecto guardado en disco?</span>
                <button
                  type="button"
                  onClick={() => void handleImportClick()}
                  className="cursor-pointer font-semibold text-sky-300 underline decoration-sky-400/40 underline-offset-4 hover:text-sky-200"
                >
                  Importar archivo .vrmproj.json
                </button>
              </div>
            </div>
          ) : (
            /* Saved Projects View */
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-slate-50">Proyectos</h1>
                  <p className="text-xs text-slate-400">
                    {projects.length} proyecto{projects.length === 1 ? "" : "s"} guardado
                    {projects.length === 1 ? "" : "s"} localmente (incluye assets importados).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 rounded-md border border-[#282e3b] bg-[#11141c] px-2.5 py-1.5 focus-within:border-amber-400/70">
                    <Search className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Buscar proyecto..."
                      aria-label="Buscar proyecto"
                      className="w-44 bg-transparent text-xs text-slate-100 placeholder-slate-500 outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-1 rounded-md border border-[#252b37] bg-[#10131a] p-0.5 text-[11px]">
                    {(
                      [
                        ["all", "Todos"],
                        ["rpg_3d", "RPG 3D"],
                        ["vn_3d", "VN 3D"],
                        ["blank", "En blanco"]
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setGenreFilter(id)}
                        className={`cursor-pointer rounded px-2 py-1 font-medium transition ${
                          genreFilter === id
                            ? "bg-amber-400/20 text-amber-200"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filtered.length === 0 ? (
                <div className="rounded-xl border border-[#242a36] bg-[#12151e] py-12 text-center text-xs text-slate-400">
                  Ningún proyecto coincide con el filtro actual.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filtered.map((proj) => {
                    const meta = GENRE_META[proj.genre] ?? GENRE_META.vn_3d;
                    const isRenaming = renamingId === proj.id;
                    return (
                      <article
                        key={proj.id}
                        className="group flex flex-col overflow-hidden rounded-xl border border-[#252b37] bg-[#13161f] transition hover:border-amber-400/50"
                      >
                        {/* Thumbnail / Cover */}
                        <button
                          type="button"
                          onClick={() => void handleOpenSaved(proj.id)}
                          className={`relative flex h-36 w-full cursor-pointer items-center justify-center overflow-hidden bg-gradient-to-br ${meta.coverBg} text-left`}
                        >
                          {proj.thumbnailDataUrl ? (
                            <img
                              src={proj.thumbnailDataUrl}
                              alt={`Vista previa de ${proj.title}`}
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                            />
                          ) : (
                            <div className="flex flex-col items-center gap-2 opacity-85">
                              {meta.icon}
                              <span className="font-mono text-[10px] tracking-widest text-slate-400 uppercase">
                                {meta.label}
                              </span>
                            </div>
                          )}
                          <span
                            className={`absolute top-2.5 left-2.5 rounded px-2 py-0.5 text-[10px] font-semibold ring-1 backdrop-blur-sm ${meta.badgeCls}`}
                          >
                            {meta.label}
                          </span>
                        </button>

                        {/* Details */}
                        <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                          <div className="space-y-1">
                            {isRenaming ? (
                              <input
                                autoFocus
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                onBlur={() => void handleRenameSubmit(proj.id)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    void handleRenameSubmit(proj.id);
                                  } else if (e.key === "Escape") {
                                    setRenamingId(null);
                                  }
                                }}
                                className="studio-input py-1 text-xs font-semibold"
                              />
                            ) : (
                              <h2 className="truncate text-sm font-bold text-slate-50">
                                {proj.title}
                              </h2>
                            )}
                            <p className="line-clamp-2 min-h-[2rem] text-[11px] leading-relaxed text-slate-400">
                              {proj.description || `Creado por ${proj.author}`}
                            </p>
                            <div className="flex items-center justify-between pt-1 font-mono text-[10px] text-slate-500 tabular-nums">
                              <span>
                                {proj.sceneCount} esc. · {proj.characterCount} pers.
                              </span>
                              <span>{formatDate(proj.updatedAt)}</span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-1.5 border-t border-[#222733] pt-2.5">
                            <button
                              type="button"
                              onClick={() => void handleOpenSaved(proj.id)}
                              className="engine-btn-accent flex-1 py-1 text-[11px]"
                            >
                              <FolderOpen className="h-3 w-3" aria-hidden="true" />
                              Abrir
                            </button>
                            <button
                              type="button"
                              title="Renombrar proyecto"
                              aria-label={`Renombrar ${proj.title}`}
                              onClick={() => {
                                setRenamingId(proj.id);
                                setRenameDraft(proj.title);
                              }}
                              className="engine-tool-btn p-1.5"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              title="Duplicar proyecto"
                              aria-label={`Duplicar ${proj.title}`}
                              onClick={() => void handleDuplicate(proj.id)}
                              className="engine-tool-btn p-1.5"
                            >
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              title="Exportar copia JSON"
                              aria-label={`Exportar ${proj.title} como JSON`}
                              onClick={() => void handleExportJson(proj.id)}
                              className="engine-tool-btn p-1.5"
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              title="Exportar respaldo portable con recursos (.vrmstage.zip)"
                              aria-label={`Exportar ${proj.title} como respaldo portable`}
                              onClick={() => void handleExportPortable(proj.id)}
                              className="engine-tool-btn p-1.5 text-emerald-300 hover:bg-emerald-500/15 hover:text-emerald-200"
                            >
                              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              title="Eliminar proyecto"
                              aria-label={`Eliminar ${proj.title}`}
                              onClick={() => setDeleteCandidate(proj)}
                              className="engine-tool-btn p-1.5 text-rose-400 hover:bg-rose-500/15 hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Drag Overlay */}
      {dragHover && (
        <div className="pointer-events-none fixed inset-4 z-50 flex items-center justify-center rounded-2xl border-2 border-dashed border-amber-400 bg-[#12100b]/80 text-sm font-semibold text-amber-200 backdrop-blur-sm">
          Suelta tu archivo .vrmproj.json o .vrmstage.zip para importarlo a tu lista de proyectos
        </div>
      )}

      {/* Create Project Modal */}
      <CreateProjectModal
        open={createOpen}
        initialGenre={createGenre}
        onClose={() => setCreateOpen(false)}
        onCreateProject={handleCreateProject}
      />

      {/* Delete Confirmation Modal */}
      <dialog
        ref={deleteDialogRef}
        aria-labelledby="delete-project-title"
        onCancel={(e) => {
          e.preventDefault();
          setDeleteCandidate(null);
        }}
        className="m-auto w-[min(420px,calc(100vw-2rem))] rounded-xl border border-[#303644] bg-[#141720] p-5 text-slate-100 shadow-2xl"
      >
        <h1 id="delete-project-title" className="text-sm font-bold text-slate-50">
          ¿Eliminar proyecto?
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          Se eliminará <strong className="text-slate-200">{deleteCandidate?.title}</strong> y sus
          recursos guardados en este navegador. Esta acción no se puede deshacer.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            autoFocus
            onClick={() => setDeleteCandidate(null)}
            className="studio-btn"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void handleConfirmDelete()}
            className="inline-flex cursor-pointer items-center justify-center rounded-md border border-rose-500/50 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/35"
          >
            Eliminar
          </button>
        </div>
      </dialog>
    </div>
  );
};
