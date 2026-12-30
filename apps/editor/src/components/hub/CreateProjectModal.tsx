import React, { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Box,
  Check,
  Compass,
  LayoutTemplate,
  Sparkles,
  Swords,
  X
} from "lucide-react";
import {
  createNewProject,
  createProjectFromTemplate,
  PROJECT_TEMPLATES,
  type AspectRatioPreset,
  type ProjectGenre,
  type ProjectTemplateId,
  type QualityPreset,
  type StagePresetId,
  type VRMStageProject
} from "@vrmstage/project-schema";

export interface CreateProjectModalProps {
  open: boolean;
  initialGenre?: ProjectGenre;
  onClose: () => void;
  onCreateProject: (project: VRMStageProject) => Promise<void> | void;
}

const GENRE_OPTIONS: {
  id: ProjectGenre;
  label: string;
  tagline: string;
  description: string;
  defaultStage: StagePresetId;
  icon: React.ReactNode;
  accent: string;
  bullets: string[];
}[] = [
  {
    id: "vn_3d",
    label: "Novela Visual 3D",
    tagline: "Escenas, diálogos ramificados y cinemáticas",
    description:
      "Arranca limpio con un escenario estilizado, un personaje editable y un nodo inicial de guion listo para escribir.",
    defaultStage: "shrine_garden",
    icon: <BookOpen className="h-4 w-4 text-amber-300" aria-hidden="true" />,
    accent: "border-amber-400/70 bg-amber-500/10 text-amber-100",
    bullets: ["1 personaje editable", "Guion inicial limpio", "Variable afinidad"]
  },
  {
    id: "rpg_3d",
    label: "RPG 3D",
    tagline: "Exploración 3ª persona, misiones y NPCs",
    description:
      "Prepara un mundo explorable con jugador WASD, un NPC guía con FSM, estadísticas base (HP/MP/oro/nivel) y una misión inicial.",
    defaultStage: "cyber_plaza",
    icon: <Swords className="h-4 w-4 text-emerald-300" aria-hidden="true" />,
    accent: "border-emerald-400/70 bg-emerald-500/10 text-emerald-100",
    bullets: ["Control 3ª persona", "Variables RPG base", "NPC con FSM"]
  },
  {
    id: "blank",
    label: "Proyecto en blanco",
    tagline: "Escenario vacío sin objetos de prueba",
    description:
      "Comienza totalmente desde cero con iluminación de estudio, cámara y rejilla para construir cualquier escena o prototipo.",
    defaultStage: "minimal_grid",
    icon: <Box className="h-4 w-4 text-sky-300" aria-hidden="true" />,
    accent: "border-sky-400/70 bg-sky-500/10 text-sky-100",
    bullets: ["0 personajes demo", "Sin diálogos previos", "Control total"]
  }
];

const STAGE_OPTIONS: { id: StagePresetId; label: string }[] = [
  { id: "minimal_grid", label: "Grilla Mínima" },
  { id: "studio_cyclorama", label: "Estudio Ciclorama" },
  { id: "shrine_garden", label: "Jardín Torii" },
  { id: "cyber_plaza", label: "Plaza Cyber" }
];

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({
  open,
  initialGenre = "vn_3d",
  onClose,
  onCreateProject
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<"clean" | "example">("clean");
  const [genre, setGenre] = useState<ProjectGenre>(initialGenre);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [description, setDescription] = useState("");
  const [stagePreset, setStagePreset] = useState<StagePresetId>(
    initialGenre === "blank"
      ? "minimal_grid"
      : initialGenre === "rpg_3d"
        ? "cyber_plaza"
        : "shrine_garden"
  );
  const [aspectRatio, setAspectRatio] = useState<AspectRatioPreset>("16:9");
  const [quality, setQuality] = useState<QualityPreset>("high");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setMode("clean");
      setGenre(initialGenre);
      setStagePreset(
        initialGenre === "blank"
          ? "minimal_grid"
          : initialGenre === "rpg_3d"
            ? "cyber_plaza"
            : "shrine_garden"
      );
      setTitle("");
      setDescription("");
      setSubmitting(false);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [initialGenre, open]);

  const handleGenrePick = (next: ProjectGenre) => {
    setGenre(next);
    const option = GENRE_OPTIONS.find((o) => o.id === next);
    if (option) setStagePreset(option.defaultStage);
  };

  const handleSubmitClean = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || submitting) return;
    setSubmitting(true);
    try {
      const next = createNewProject({
        title: cleanTitle,
        author: author.trim() || undefined,
        description: description.trim() || undefined,
        genre,
        stagePreset,
        aspectRatio,
        quality
      });
      await onCreateProject(next);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateExample = async (templateId: ProjectTemplateId) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const next = createProjectFromTemplate(templateId);
      if (title.trim()) next.meta.title = title.trim();
      if (author.trim()) next.meta.author = author.trim();
      await onCreateProject(next);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="create-project-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(760px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[#303644] bg-[#13161e] p-0 text-slate-100 shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[#242934] bg-[#181c25] px-5 py-4">
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-semibold tracking-wider text-amber-300 uppercase">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Nuevo proyecto</span>
          </div>
          <h1 id="create-project-title" className="text-base font-bold text-slate-50">
            Configura tu espacio en VRMStage
          </h1>
          <p className="text-xs text-slate-400">
            Elige una base limpia para Novela Visual 3D, RPG 3D o un proyecto totalmente vacío.
          </p>
        </div>

        <button
          type="button"
          aria-label="Cerrar ventana"
          onClick={onClose}
          className="cursor-pointer rounded-md p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Mode Switch */}
      <div className="flex items-center gap-1 border-b border-[#222732] bg-[#101319] px-5 py-2">
        <button
          type="button"
          onClick={() => setMode("clean")}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
            mode === "clean"
              ? "bg-amber-400/18 text-amber-200 ring-1 ring-amber-400/45"
              : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-200"
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Proyecto limpio</span>
        </button>
        <button
          type="button"
          onClick={() => setMode("example")}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
            mode === "example"
              ? "bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/45"
              : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-200"
          }`}
        >
          <LayoutTemplate className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Ejemplos opcionales</span>
        </button>
      </div>

      {mode === "clean" ? (
        <form onSubmit={handleSubmitClean} className="space-y-5 p-5">
          {/* Genre cards */}
          <fieldset className="space-y-2">
            <legend className="text-[11px] font-semibold tracking-wider text-slate-300 uppercase">
              Género base
            </legend>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {GENRE_OPTIONS.map((opt) => {
                const selected = genre === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleGenrePick(opt.id)}
                    className={`flex cursor-pointer flex-col justify-between gap-2 rounded-lg border p-3 text-left transition ${
                      selected
                        ? opt.accent
                        : "border-[#262c39] bg-[#0f1218] text-slate-300 hover:border-[#3c4557]"
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        {opt.icon}
                        {selected && <Check className="h-3.5 w-3.5 text-amber-300" />}
                      </div>
                      <div className="text-xs font-bold text-slate-50">{opt.label}</div>
                      <div className="text-[10.5px] leading-snug text-slate-400">
                        {opt.tagline}
                      </div>
                      <p className="text-[10.5px] leading-relaxed text-slate-300/90">
                        {opt.description}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {opt.bullets.map((b) => (
                        <span
                          key={b}
                          className="rounded bg-black/30 px-1.5 py-0.5 text-[9.5px] text-slate-300"
                        >
                          {b}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Identity fields */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-300">
                Nombre del proyecto <span className="text-amber-300">*</span>
              </span>
              <input
                required
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Crónicas de Aether"
                className="studio-input bg-[#0d1016] text-xs"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-300">Autor / Estudio</span>
              <input
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Tu nombre o equipo"
                className="studio-input bg-[#0d1016] text-xs"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-slate-300">Descripción breve (opcional)</span>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Resume la premisa o el estilo visual de tu juego..."
              className="studio-input bg-[#0d1016] text-xs"
            />
          </label>

          {/* Technical settings */}
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#232834] bg-[#0f1218] p-3 sm:grid-cols-3">
            <label className="block space-y-1 text-[11px]">
              <span className="text-slate-400">Escenario inicial</span>
              <select
                value={stagePreset}
                onChange={(e) => setStagePreset(e.target.value as StagePresetId)}
                className="studio-input py-1 text-[11px]"
              >
                {STAGE_OPTIONS.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-[11px]">
              <span className="text-slate-400">Relación de aspecto</span>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatioPreset)}
                className="studio-input py-1 text-[11px]"
              >
                <option value="16:9">16:9 (Estándar)</option>
                <option value="free">Libre (Adaptable)</option>
                <option value="21:9">21:9 (Ultrawide)</option>
                <option value="4:3">4:3 (Clásico)</option>
              </select>
            </label>

            <label className="block space-y-1 text-[11px]">
              <span className="text-slate-400">Calidad GPU inicial</span>
              <select
                value={quality}
                onChange={(e) => setQuality(e.target.value as QualityPreset)}
                className="studio-input py-1 text-[11px]"
              >
                <option value="high">Alta (Sombras 2K + Bloom)</option>
                <option value="medium">Media (Equilibrada)</option>
                <option value="low">Baja (Ligera)</option>
              </select>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#222732] pt-3">
            <button type="button" onClick={onClose} className="studio-btn">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!title.trim() || submitting}
              className="engine-btn-accent px-4"
            >
              {submitting ? "Creando..." : "Crear y abrir proyecto"}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4 p-5">
          <p className="text-xs text-slate-400">
            Estos proyectos de ejemplo son opcionales y se guardan como una copia editable dentro de tu lista de proyectos.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {PROJECT_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-[#282e3b] bg-[#0f1218] p-3.5 transition hover:border-sky-400/50"
              >
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-slate-100">{tpl.name}</div>
                  <div className="text-[10.5px] text-amber-300/90">{tpl.tagline}</div>
                  <p className="text-[11px] leading-relaxed text-slate-400">{tpl.description}</p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {tpl.highlights.map((h) => (
                      <span
                        key={h}
                        className="rounded bg-slate-900 px-1.5 py-0.5 text-[9.5px] text-slate-300"
                      >
                        {h}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleCreateExample(tpl.id)}
                  className="studio-btn w-full justify-center py-1.5 text-[11px] hover:border-sky-400/60 hover:text-sky-200"
                >
                  Crear copia desde ejemplo
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </dialog>
  );
};
