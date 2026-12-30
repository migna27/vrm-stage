import React, { useEffect, useId, useRef, useState } from "react";
import { Image, Palette, Settings2, Sparkles, X } from "lucide-react";
import {
  GAME_UI_THEME_LIST,
  GAME_UI_THEME_STYLES,
  resolveGameUiConfig,
  type GameDialogueLayout,
  type GameTextSpeed,
  type ProjectGenre
} from "@vrmstage/project-schema";
import { useProjectStore } from "../store/useProjectStore";

export interface GameSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

const LAYOUT_OPTIONS: { id: GameDialogueLayout; label: string }[] = [
  { id: "bottom", label: "Inferior clásico" },
  { id: "floating", label: "Tarjeta flotante" },
  { id: "cinematic", label: "Panorámico cine" }
];

const TEXT_SPEED_OPTIONS: { id: GameTextSpeed; label: string }[] = [
  { id: "slow", label: "Lenta" },
  { id: "normal", label: "Normal" },
  { id: "fast", label: "Rápida" },
  { id: "instant", label: "Instantánea" }
];

const GENRE_OPTIONS: { id: ProjectGenre; label: string }[] = [
  { id: "vn_3d", label: "Novela Visual 3D" },
  { id: "rpg_3d", label: "RPG 3D" },
  { id: "blank", label: "Proyecto en blanco" }
];

export const GameSettingsModal: React.FC<GameSettingsModalProps> = ({ open, onClose }) => {
  const { project, updateProjectMeta, updateGameUi } = useProjectStore();
  const [previewMode, setPreviewMode] = useState<"title" | "dialogue">("title");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Light-dismiss fallback for browsers without <dialog closedby> support
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, []);

  const ui = resolveGameUiConfig(project.gameUi, project.meta.genre);
  const theme = GAME_UI_THEME_STYLES[ui.themePreset];
  const textureAssets = project.assets.filter((a) => a.kind === "texture");
  const coverAsset = ui.titleCoverAssetId
    ? textureAssets.find((a) => a.id === ui.titleCoverAssetId)
    : undefined;
  const genreLabel =
    project.meta.genre === "rpg_3d"
      ? "RPG 3D"
      : project.meta.genre === "vn_3d"
        ? "Novela Visual 3D"
        : "Proyecto 3D";
  const startLabel =
    ui.startButtonLabel?.trim() ||
    (project.meta.genre === "rpg_3d" ? "Iniciar Aventura" : "Iniciar Historia");

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={() => onCloseRef.current()}
      {...({ closedby: "any" } as Record<string, string>)}
      className="m-auto w-[min(980px,calc(100vw-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl border border-[#2f3748] bg-[#121620] p-0 text-slate-100 shadow-2xl"
    >
      <div className="flex flex-col" style={{ accentColor: ui.accentColor }}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#252c3b] bg-[#161b27] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <h1 id={titleId} className="text-sm font-bold text-slate-50">
              Ajustes del Juego e Interfaz
            </h1>
          </div>
          <button
            type="button"
            aria-label="Cerrar ajustes del juego"
            onClick={() => dialogRef.current?.close()}
            className="engine-tool-btn p-1.5 text-slate-300"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-[1.08fr_0.92fr]">
          {/* Left: Form Controls */}
          <div className="space-y-5">
            {/* Identity & Cover */}
            <section className="space-y-3 rounded-xl border border-[#252c3b] bg-[#0e121a] p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-sky-300 uppercase">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Identidad y Portada</span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="block space-y-1 text-[11px] text-slate-300 sm:col-span-2">
                  <span>Título del juego</span>
                  <input
                    autoFocus
                    className="studio-input"
                    value={project.meta.title}
                    onChange={(e) => updateProjectMeta({ title: e.target.value })}
                  />
                </label>

                <label className="block space-y-1 text-[11px] text-slate-300 sm:col-span-2">
                  <span>Subtítulo en portada</span>
                  <input
                    className="studio-input"
                    placeholder="Ej. Capítulo 1 · El Santuario de Cristal"
                    value={ui.titleSubtitle ?? ""}
                    onChange={(e) => updateGameUi({ titleSubtitle: e.target.value })}
                  />
                </label>

                <label className="block space-y-1 text-[11px] text-slate-300">
                  <span>Autor</span>
                  <input
                    className="studio-input"
                    value={project.meta.author}
                    onChange={(e) => updateProjectMeta({ author: e.target.value })}
                  />
                </label>

                <label className="block space-y-1 text-[11px] text-slate-300">
                  <span>Versión</span>
                  <input
                    className="studio-input font-mono"
                    value={project.meta.version}
                    onChange={(e) => updateProjectMeta({ version: e.target.value })}
                  />
                </label>

                <label className="block space-y-1 text-[11px] text-slate-300">
                  <span>Género principal</span>
                  <select
                    className="studio-input"
                    value={project.meta.genre ?? "vn_3d"}
                    onChange={(e) =>
                      updateProjectMeta({ genre: e.target.value as ProjectGenre })
                    }
                  >
                    {GENRE_OPTIONS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1 text-[11px] text-slate-300">
                  <span>Texto botón inicio</span>
                  <input
                    className="studio-input"
                    placeholder="Iniciar Historia"
                    value={ui.startButtonLabel ?? ""}
                    onChange={(e) => updateGameUi({ startButtonLabel: e.target.value })}
                  />
                </label>

                <label className="block space-y-1 text-[11px] text-slate-300 sm:col-span-2">
                  <span className="flex items-center gap-1">
                    <Image className="h-3 w-3 text-slate-400" aria-hidden="true" />
                    Imagen de portada (desde Recursos)
                  </span>
                  <select
                    className="studio-input"
                    value={ui.titleCoverAssetId ?? ""}
                    onChange={(e) =>
                      updateGameUi({
                        titleCoverAssetId: e.target.value || undefined
                      })
                    }
                  >
                    <option value="">Fondo degradado del tema (usar escena 3D)</option>
                    {textureAssets.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={ui.showTitleAuthor ?? true}
                  onChange={(e) => updateGameUi({ showTitleAuthor: e.target.checked })}
                />
                <span>Mostrar autor y versión en portada</span>
              </label>
            </section>

            {/* UI Theme & Dialogue */}
            <section className="space-y-3 rounded-xl border border-[#252c3b] bg-[#0e121a] p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-amber-300 uppercase">
                <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tema Visual y Diálogos</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {GAME_UI_THEME_LIST.map((preset) => {
                  const selected = ui.themePreset === preset.id;
                  const st = GAME_UI_THEME_STYLES[preset.id];
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        updateGameUi({
                          themePreset: preset.id,
                          accentColor: preset.defaultAccent
                        })
                      }
                      className={`flex cursor-pointer flex-col items-start gap-1 rounded-lg border p-2.5 text-left transition ${
                        selected
                          ? "border-amber-300/80 bg-[#1a2030] ring-1 ring-amber-300/40"
                          : "border-[#252d3e] bg-[#121621] hover:border-slate-500"
                      }`}
                    >
                      <div className="flex w-full items-center gap-1.5">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full ring-1 ring-white/25"
                          style={{ backgroundColor: preset.defaultAccent }}
                        />
                        <span className="truncate text-[11px] font-semibold text-slate-100">
                          {preset.label}
                        </span>
                      </div>
                      <span
                        className="line-clamp-1 text-[10px]"
                        style={{ color: st.mutedTextColor }}
                      >
                        {preset.description}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                <label className="block space-y-1 text-[11px] text-slate-300">
                  <span>Color de acento</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={ui.accentColor}
                      onChange={(e) => updateGameUi({ accentColor: e.target.value })}
                      className="h-8 w-11 cursor-pointer rounded border border-slate-700 bg-slate-950 p-0.5"
                    />
                    <input
                      type="text"
                      value={ui.accentColor}
                      onChange={(e) => updateGameUi({ accentColor: e.target.value })}
                      className="studio-input flex-1 font-mono text-[11px]"
                    />
                  </div>
                </label>

                <label className="block space-y-1 text-[11px] text-slate-300">
                  <span>Disposición de diálogo</span>
                  <select
                    className="studio-input"
                    value={ui.dialogueLayout}
                    onChange={(e) =>
                      updateGameUi({ dialogueLayout: e.target.value as GameDialogueLayout })
                    }
                  >
                    {LAYOUT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1 text-[11px] text-slate-300">
                  <div className="flex justify-between">
                    <span>Opacidad de caja</span>
                    <span className="font-mono text-[10px] text-slate-300 tabular-nums">
                      {Math.round(ui.dialogueOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1}
                    step={0.02}
                    value={ui.dialogueOpacity}
                    onChange={(e) =>
                      updateGameUi({ dialogueOpacity: parseFloat(e.target.value) })
                    }
                    className="w-full cursor-pointer"
                  />
                </label>

                <label className="block space-y-1 text-[11px] text-slate-300">
                  <span>Velocidad de texto por defecto</span>
                  <select
                    className="studio-input"
                    value={ui.textSpeed}
                    onChange={(e) =>
                      updateGameUi({ textSpeed: e.target.value as GameTextSpeed })
                    }
                  >
                    {TEXT_SPEED_OPTIONS.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </section>
          </div>

          {/* Right: Live Preview */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider text-slate-300 uppercase">
                Vista previa en vivo
              </span>
              <div
                role="tablist"
                aria-label="Modo de vista previa"
                className="flex items-center gap-0.5 rounded-md bg-[#0b0e15] p-0.5 ring-1 ring-[#252c3b]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewMode === "title"}
                  onClick={() => setPreviewMode("title")}
                  className={`cursor-pointer rounded px-2.5 py-1 text-[10.5px] font-medium transition ${
                    previewMode === "title"
                      ? "bg-[#1a2232] text-slate-100"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Portada
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewMode === "dialogue"}
                  onClick={() => setPreviewMode("dialogue")}
                  className={`cursor-pointer rounded px-2.5 py-1 text-[10.5px] font-medium transition ${
                    previewMode === "dialogue"
                      ? "bg-[#1a2232] text-slate-100"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Diálogo
                </button>
              </div>
            </div>

            <div className="relative flex aspect-video w-full flex-col justify-end overflow-hidden rounded-xl border border-[#2d3648] bg-[#070a12] shadow-inner">
              {/* Background */}
              {coverAsset ? (
                <>
                  <img
                    src={coverAsset.url}
                    alt="Vista previa de portada"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-slate-950/55" />
                </>
              ) : (
                <div
                  className="absolute inset-0"
                  style={{ background: theme.titleBackdrop }}
                />
              )}

              {previewMode === "title" ? (
                <div className="relative z-10 flex h-full flex-col items-center justify-center gap-2.5 px-6 text-center">
                  <span
                    className="rounded-full border px-2.5 py-0.5 text-[9.5px] font-semibold tracking-wider uppercase"
                    style={{
                      borderColor: theme.borderColor,
                      color: theme.mutedTextColor,
                      backgroundColor: `rgba(${theme.panelBgRgb}, 0.7)`
                    }}
                  >
                    {genreLabel}
                  </span>
                  <div
                    className="text-xl font-extrabold tracking-tight drop-shadow sm:text-2xl"
                    style={{ color: theme.textColor }}
                  >
                    {project.meta.title || "Título del Juego"}
                  </div>
                  {ui.titleSubtitle && (
                    <div className="max-w-sm text-xs" style={{ color: theme.mutedTextColor }}>
                      {ui.titleSubtitle}
                    </div>
                  )}
                  <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                    <span
                      className="rounded-xl px-4 py-1.5 text-[11px] font-bold text-slate-950 shadow-lg"
                      style={{ backgroundColor: ui.accentColor }}
                    >
                      ▶ {startLabel}
                    </span>
                    <span
                      className="rounded-xl border px-3 py-1.5 text-[11px] font-medium"
                      style={{
                        borderColor: theme.borderColor,
                        color: theme.textColor,
                        backgroundColor: `rgba(${theme.panelBgRgb}, 0.65)`
                      }}
                    >
                      Opciones
                    </span>
                  </div>
                  {(ui.showTitleAuthor ?? true) && (
                    <div
                      className="mt-2 font-mono text-[9.5px] opacity-80"
                      style={{ color: theme.mutedTextColor }}
                    >
                      {project.meta.author} · v{project.meta.version}
                    </div>
                  )}
                </div>
              ) : (
                <div className="relative z-10 flex h-full flex-col justify-end gap-2">
                  {/* Mock choice pill */}
                  <div className="mx-auto w-[72%] space-y-1 px-2">
                    <div
                      className="rounded-lg border px-3 py-1.5 text-[10.5px] font-medium backdrop-blur-sm"
                      style={{
                        backgroundColor: `rgba(${theme.panelBgRgb}, ${ui.dialogueOpacity})`,
                        borderColor: ui.accentColor,
                        color: theme.textColor
                      }}
                    >
                      ▸ Explorar la plaza central
                    </div>
                  </div>

                  {/* Mock Dialogue Box */}
                  <div
                    className={
                      ui.dialogueLayout === "cinematic"
                        ? "w-full"
                        : ui.dialogueLayout === "floating"
                          ? "mx-auto mb-4 w-[86%]"
                          : "mx-auto mb-2.5 w-[92%]"
                    }
                  >
                    <div
                      className={`relative border px-4 py-3 backdrop-blur-md ${
                        ui.dialogueLayout === "cinematic"
                          ? "rounded-none border-x-0 border-b-0"
                          : "rounded-xl"
                      }`}
                      style={{
                        backgroundColor: `rgba(${theme.panelBgRgb}, ${ui.dialogueOpacity})`,
                        borderColor: theme.borderColor,
                        color: theme.textColor
                      }}
                    >
                      <span
                        className="absolute -top-3 left-3.5 rounded-md px-2.5 py-0.5 text-[9.5px] font-bold text-[#0b1120] shadow"
                        style={{ backgroundColor: ui.accentColor }}
                      >
                        Protagonista
                      </span>
                      <p className="pt-1 text-[11px] leading-relaxed">
                        Así lucirá tu interfaz dentro del juego exportado.
                        <span
                          className="ml-0.5 inline-block h-3 w-1 align-middle"
                          style={{ backgroundColor: ui.accentColor }}
                        />
                      </p>
                      <div
                        className="mt-1.5 flex items-center justify-between text-[9px]"
                        style={{ color: theme.mutedTextColor }}
                      >
                        <span>Auto · Skip · Historial</span>
                        <span style={{ color: ui.accentColor }}>Espacio ▾</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-[#252c3b] bg-[#0e121a] p-3 text-[11px] leading-relaxed text-slate-400">
              <strong className="text-slate-200">Tema activo:</strong> {theme.label} ·{" "}
              <span className="font-mono text-[10px] text-slate-300">
                {Math.round(ui.dialogueOpacity * 100)}%
              </span>{" "}
              opacidad · velocidad <strong className="text-slate-200">{ui.textSpeed}</strong>. Los
              cambios se guardan en el proyecto y se aplican tanto al editor como al juego
              exportado.
            </div>

            <div className="mt-auto flex justify-end pt-2">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="engine-btn-accent px-4"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
};
