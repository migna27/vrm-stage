import React, { useEffect, useRef, useState } from "react";
import {
  Copy,
  FolderOpen,
  Gamepad2,
  LayoutTemplate,
  Maximize2,
  Move,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  Redo2,
  RotateCw,
  Save,
  Search,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  X
} from "lucide-react";
import type {
  AspectRatioPreset,
  CameraPresetName,
  ControllerMode,
  QualityPreset,
  VRMStageProject
} from "@vrmstage/project-schema";
import { validateProject } from "@vrmstage/project-schema";
import { useProjectStore } from "./store/useProjectStore";
import { PlatformBridge } from "./platform/PlatformBridge";
import { EngineProvider, useEngine } from "./context/EngineContext";
import { getPanelDescriptor, STUDIO_PANEL_REGISTRY } from "./patterns/PanelRegistry";
import { VisualNovelOverlay } from "./components/VisualNovelOverlay";
import { ExportModal } from "./components/ExportModal";
import { CommandPalette } from "./components/CommandPalette";
import { TemplatePickerModal } from "./components/TemplatePickerModal";
import { UpdateModal } from "./components/UpdateModal";
import {
  clearProjectAutosave,
  loadProjectAutosave,
  type EditorAutosavePayload
} from "./store/projectAutosave";
import {
  checkForUpdates,
  getCurrentAppVersion,
  type AvailableUpdateInfo
} from "./platform/UpdaterService";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable;
}

const StudioShell: React.FC = () => {
  const {
    project,
    activeTab,
    selectedCharacterId,
    selectedAttachmentId,
    isPlaying,
    fps,
    statusMessage,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
    sidebarCollapsed,
    gizmoMode,
    gizmoTargetKind,
    lastAutosavedAt,
    setActiveTab,
    setStatusMessage,
    undo,
    redo,
    toggleSidebar,
    setGizmoMode,
    setGizmoTargetKind,
    loadProject,
    updateMetaTitle,
    updateRenderSettings,
    setActiveScene,
    addScene,
    duplicateActiveScene,
    removeScene,
    addAsset,
    updateCharacter
  } = useProjectStore();

  const {
    viewportRef,
    dialogueState,
    screenFade,
    videoOverlay,
    cinematicBanner,
    runtimeQuests,
    notifications,
    audioMuted,
    saveSlots,
    togglePlay,
    toggleThirdPerson,
    applyQuickCamera,
    setTalking,
    advanceDialogue,
    chooseDialogue,
    getDialogueBacklog,
    syncResetCamera,
    toggleAudioMute,
    playSfx,
    playVoiceBlip,
    refreshSaveSlots,
    saveToSlot,
    loadFromSlot,
    deleteSaveSlot
  } = useEngine();

  const openProjectInputRef = useRef<HTMLInputElement>(null);
  const [dragHover, setDragHover] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [appVersion, setAppVersion] = useState("0.1.0");
  const [availableUpdate, setAvailableUpdate] = useState<AvailableUpdateInfo | null>(null);
  const [autosaveCandidate, setAutosaveCandidate] = useState<EditorAutosavePayload | null>(() =>
    loadProjectAutosave()
  );

  useEffect(() => {
    void getCurrentAppVersion().then(setAppVersion);
    if (!PlatformBridge.isDesktop()) return;
    const timer = setTimeout(() => {
      void checkForUpdates()
        .then((info) => {
          if (info.available) {
            setAvailableUpdate(info);
          }
        })
        .catch(() => {
          // Silent background check: ignore offline or network errors
        });
    }, 3000);
    return () => clearTimeout(timer);
  }, []);

  const activeScene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  const activeChar =
    activeScene?.characters.find((c) => c.id === selectedCharacterId) ?? activeScene?.characters[0];
  const currentMode: ControllerMode = activeChar?.controllerMode ?? "vn_stage";
  const activePanel = getPanelDescriptor(activeTab);

  // Global keyboard shortcuts (Ctrl+K, Ctrl+Z, Ctrl+Shift+Z/Ctrl+Y, Ctrl+B, W/E/R/Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (mod && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleSidebar();
        return;
      }
      if (isTypingTarget(e.target)) return;

      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
      }
      if (mod && ((e.key.toLowerCase() === "z" && e.shiftKey) || e.key.toLowerCase() === "y")) {
        e.preventDefault();
        redo();
        return;
      }

      if (!mod && !paletteOpen && !exportOpen && !templatesOpen && !isPlaying && currentMode !== "third_person") {
        const key = e.key.toLowerCase();
        if (key === "w") {
          setGizmoMode("translate");
        } else if (key === "e") {
          setGizmoMode("rotate");
        } else if (key === "r") {
          setGizmoMode("scale");
        } else if (key === "escape") {
          setGizmoMode("off");
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentMode, exportOpen, isPlaying, paletteOpen, redo, setGizmoMode, templatesOpen, toggleSidebar, undo]);

  const handleGlobalDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragHover(false);
    const files = e.dataTransfer.files;
    if (!files || files.length === 0) return;

    for (const file of Array.from(files)) {
      const entry = PlatformBridge.fileToAssetEntry(file);
      addAsset(entry, file);
      if (entry.kind === "vrm" && activeChar) {
        updateCharacter(activeChar.id, (c) => ({ ...c, assetId: entry.id }));
        setStatusMessage(`Personaje VRM cargado por arrastre: ${file.name}`);
      } else {
        setStatusMessage(`Recurso añadido a la biblioteca: ${file.name}`);
      }
    }
  };

  const loadProjectFromJsonText = (text: string) => {
    try {
      const parsed = JSON.parse(text) as VRMStageProject;
      const errors = validateProject(parsed).filter((i) => i.severity === "error");
      if (errors.length > 0) {
        setStatusMessage(`Proyecto inválido: ${errors[0].message}`);
      } else {
        loadProject(parsed);
        syncResetCamera(parsed);
        setStatusMessage(`Proyecto abierto: ${parsed.meta.title}`);
      }
    } catch (err) {
      setStatusMessage(`Error al abrir JSON: ${String(err)}`);
    }
  };

  const handleOpenProjectClick = async () => {
    if (PlatformBridge.isDesktop()) {
      try {
        const text = await PlatformBridge.openProjectJson();
        if (text) loadProjectFromJsonText(text);
      } catch (err) {
        setStatusMessage(String(err));
      }
      return;
    }
    openProjectInputRef.current?.click();
  };

  const handleOpenProjectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    loadProjectFromJsonText(await file.text());
    e.target.value = "";
  };

  return (
    <div
      className="flex h-screen w-screen flex-col bg-slate-950 text-slate-100"
      onDragOver={(e) => {
        e.preventDefault();
        setDragHover(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragHover(false);
      }}
      onDrop={handleGlobalDrop}
    >
      {/* TOP STUDIO BAR */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-900/95 px-3">
        <div className="flex items-center gap-2">
          <button
            className="studio-btn px-2 py-1"
            title={sidebarCollapsed ? "Mostrar panel lateral (Ctrl+B)" : "Ocultar panel lateral (Ctrl+B)"}
            onClick={toggleSidebar}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-3.5 w-3.5 text-sky-400" />
            ) : (
              <PanelLeftClose className="h-3.5 w-3.5" />
            )}
          </button>

          <div className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-500/20 to-indigo-500/20 px-2.5 py-1 ring-1 ring-sky-400/30">
            <Sparkles className="h-4 w-4 text-sky-400" />
            <span className="text-xs font-extrabold tracking-wide text-sky-200">VRMStage</span>
          </div>

          <input
            value={project.meta.title}
            onChange={(e) => updateMetaTitle(e.target.value)}
            className="w-36 rounded bg-transparent px-1.5 py-1 text-xs font-medium text-slate-200 outline-none hover:bg-slate-800/70 focus:bg-slate-800 xl:w-44"
            title="Título del proyecto"
          />

          <div className="hidden items-center gap-1 sm:flex">
            <button
              className="studio-btn px-2 py-1 disabled:opacity-40"
              disabled={!canUndo}
              title={undoLabel ? `Deshacer: ${undoLabel} (Ctrl+Z)` : "Deshacer (Ctrl+Z)"}
              onClick={undo}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              className="studio-btn px-2 py-1 disabled:opacity-40"
              disabled={!canRedo}
              title={redoLabel ? `Rehacer: ${redoLabel} (Ctrl+Shift+Z)` : "Rehacer (Ctrl+Shift+Z)"}
              onClick={redo}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="hidden items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/80 px-1 py-0.5 md:flex">
            <select
              className="max-w-28 bg-transparent px-1 text-[11px] font-medium text-sky-200 outline-none"
              title="Escena activa"
              value={project.activeSceneId}
              onChange={(e) => {
                setActiveScene(e.target.value);
                syncResetCamera({ ...project, activeSceneId: e.target.value });
              }}
            >
              {project.scenes.map((s) => (
                <option key={s.id} value={s.id} className="bg-slate-900 text-slate-100">
                  {s.name}
                </option>
              ))}
            </select>
            <button
              className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-sky-300"
              title="Nueva escena"
              onClick={() => addScene()}
            >
              <Plus className="h-3 w-3" />
            </button>
            <button
              className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-indigo-300"
              title="Duplicar escena activa"
              onClick={duplicateActiveScene}
            >
              <Copy className="h-3 w-3" />
            </button>
            <button
              className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-30"
              title="Eliminar escena activa"
              disabled={project.scenes.length <= 1}
              onClick={() => removeScene(project.activeSceneId)}
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Play / 3rd Person / Quick Camera Controls */}
        <div className="flex items-center gap-1.5">
          <button
            className={isPlaying ? "studio-btn border-rose-500/60 bg-rose-500/20 text-rose-200" : "studio-btn-primary"}
            onClick={togglePlay}
          >
            {isPlaying ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isPlaying ? "Detener" : "Jugar VN"}
          </button>

          <button
            className={`studio-btn ${
              currentMode === "third_person"
                ? "border-emerald-400/70 bg-emerald-500/20 text-emerald-200"
                : ""
            }`}
            onClick={toggleThirdPerson}
            title="Alternar controlador 3ª persona WASD"
          >
            <Gamepad2 className="h-3.5 w-3.5" /> 3ª Persona
          </button>

          <div className="mx-1 hidden h-5 w-px bg-slate-800 xl:block" />

          <div className="hidden items-center gap-1 xl:flex">
            {(
              [
                ["closeup", "Rostro"],
                ["medium", "Medio"],
                ["wide", "General"],
                ["over_shoulder", "Hombro"]
              ] as [CameraPresetName, string][]
            ).map(([preset, label]) => (
              <button
                key={preset}
                className="studio-btn py-1 text-[11px]"
                onClick={() => applyQuickCamera(preset)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Palette / GPU Resolution / Quality / Save / Export */}
        <div className="flex items-center gap-1.5">
          <button
            className="studio-btn hidden items-center gap-1.5 py-1 text-[11px] text-slate-300 lg:flex"
            title="Abrir Paleta de Comandos (Ctrl+K)"
            onClick={() => setPaletteOpen(true)}
          >
            <Search className="h-3.5 w-3.5 text-sky-400" />
            <span>Comandos</span>
            <kbd className="rounded border border-slate-700 bg-slate-950 px-1 py-0.2 font-mono text-[9.5px] text-slate-400">
              Ctrl+K
            </kbd>
          </button>

          <select
            className="studio-input w-18 py-1 text-[11px]"
            title="Relación de aspecto"
            value={project.renderSettings.aspectRatio}
            onChange={(e) =>
              updateRenderSettings({ aspectRatio: e.target.value as AspectRatioPreset })
            }
          >
            <option value="free">Libre</option>
            <option value="16:9">16:9</option>
            <option value="21:9">21:9</option>
            <option value="4:3">4:3</option>
          </select>

          <select
            className="studio-input w-18 py-1 text-[11px]"
            title="Calidad GPU"
            value={project.renderSettings.quality}
            onChange={(e) => updateRenderSettings({ quality: e.target.value as QualityPreset })}
          >
            <option value="high">Alta</option>
            <option value="medium">Media</option>
            <option value="low">Baja</option>
          </select>

          <span className="hidden rounded bg-slate-950 px-2 py-1 font-mono text-[10px] text-emerald-400 2xl:inline">
            {fps} FPS
          </span>

          <button
            className={`studio-btn px-2 py-1 ${audioMuted ? "border-rose-500/40 text-rose-300" : "text-slate-300"}`}
            title={audioMuted ? "Activar audio (Silenciado)" : "Silenciar audio"}
            onClick={toggleAudioMute}
          >
            {audioMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          <button
            className="studio-btn hidden items-center gap-1 py-1 text-[11px] sm:flex"
            title="Cargar Plantilla de Proyecto"
            onClick={() => setTemplatesOpen(true)}
          >
            <LayoutTemplate className="h-3.5 w-3.5 text-indigo-400" /> Plantillas
          </button>

          <input
            ref={openProjectInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleOpenProjectFile}
          />
          <button
            className="studio-btn"
            title="Abrir proyecto JSON"
            onClick={() => void handleOpenProjectClick()}
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </button>
          <button
            className="studio-btn"
            title="Guardar proyecto (.vrmproj.json)"
            onClick={async () => {
              const saved = await PlatformBridge.saveProjectJson(project);
              setStatusMessage(`Proyecto guardado: ${saved}`);
            }}
          >
            <Save className="h-3.5 w-3.5" />
          </button>
          {lastAutosavedAt && (
            <span
              className="hidden rounded bg-slate-950/70 px-1.5 py-0.5 font-mono text-[9.5px] text-slate-400 2xl:inline"
              title="Último autoguardado local en el editor"
            >
              Autoguardado {new Date(lastAutosavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </span>
          )}
          <button
            className={`studio-btn px-2 py-1 font-mono text-[10.5px] ${
              availableUpdate?.available
                ? "border-indigo-400/70 bg-indigo-500/25 text-indigo-100"
                : "text-slate-300"
            }`}
            title={
              availableUpdate?.available
                ? `Actualización disponible: v${availableUpdate.version}`
                : "Buscar actualizaciones del motor"
            }
            onClick={() => setUpdatesOpen(true)}
          >
            {availableUpdate?.available ? `↑ v${availableUpdate.version}` : `v${appVersion}`}
          </button>
          <button className="studio-btn" onClick={() => setExportOpen(true)}>
            <Package className="h-3.5 w-3.5 text-sky-400" /> Exportar
          </button>
        </div>
      </header>

      {/* Autosave Recovery Banner */}
      {autosaveCandidate && !isPlaying && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-500/35 bg-amber-950/45 px-4 py-1.5 text-xs text-amber-100">
          <span>
            Se encontró una sesión autoguardada de{" "}
            <strong>{autosaveCandidate.project.meta.title}</strong> (
            {new Date(autosaveCandidate.savedAt).toLocaleString()}).
          </span>
          <div className="flex items-center gap-1.5">
            <button
              className="studio-btn border-amber-400/60 bg-amber-500/20 py-0.5 text-[11px] text-amber-100 hover:bg-amber-500/35"
              onClick={() => {
                loadProject(autosaveCandidate.project);
                syncResetCamera(autosaveCandidate.project);
                setAutosaveCandidate(null);
                setStatusMessage(`Sesión autoguardada restaurada: ${autosaveCandidate.project.meta.title}`);
              }}
            >
              Restaurar
            </button>
            <button
              className="studio-btn py-0.5 text-[11px]"
              onClick={() => {
                clearProjectAutosave();
                setAutosaveCandidate(null);
              }}
            >
              Descartar
            </button>
          </div>
        </div>
      )}

      {/* MAIN STUDIO WORKSPACE */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT STUDIO SIDEBAR (Hidden during Playtest or when collapsed) */}
        {!isPlaying && !sidebarCollapsed && (
          <aside className="flex w-[360px] shrink-0 flex-col border-r border-slate-800/90 bg-slate-950/95">
            {/* Registry-driven Tabs */}
            <nav className="grid grid-cols-6 border-b border-slate-800 bg-slate-900/70 p-1">
              {STUDIO_PANEL_REGISTRY.map((panel) => (
                <button
                  key={panel.id}
                  onClick={() => setActiveTab(panel.id)}
                  title={`${panel.label} (${panel.shortcut})`}
                  className={`flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[9.5px] font-medium transition ${
                    activeTab === panel.id
                      ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40"
                      : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                  }`}
                >
                  {panel.icon}
                  <span className="truncate">{panel.shortLabel}</span>
                </button>
              ))}
            </nav>

            {/* Active Studio Panel */}
            <div className="min-h-0 flex-1 overflow-hidden">{activePanel.render()}</div>
          </aside>
        )}

        {/* CENTER 3D GPU VIEWPORT */}
        <main className="relative flex flex-1 items-center justify-center overflow-hidden bg-black">
          <div ref={viewportRef} className="flex h-full w-full items-center justify-center" />

          {/* Floating 3D Transform Gizmo Toolbar */}
          {!isPlaying && currentMode !== "third_person" && (
            <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-950/85 p-1 shadow-lg backdrop-blur-md">
              <div className="flex items-center gap-0.5 rounded-lg bg-slate-900/90 p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => setGizmoTargetKind("character")}
                  className={`cursor-pointer rounded-md px-2 py-1 font-medium transition ${
                    gizmoTargetKind === "character"
                      ? "bg-sky-500/25 text-sky-200"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Avatar
                </button>
                <button
                  type="button"
                  disabled={!selectedAttachmentId}
                  onClick={() => setGizmoTargetKind("attachment")}
                  className={`cursor-pointer rounded-md px-2 py-1 font-medium transition disabled:cursor-not-allowed disabled:opacity-35 ${
                    gizmoTargetKind === "attachment"
                      ? "bg-indigo-500/25 text-indigo-200"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Accesorio
                </button>
              </div>
              <div className="mx-0.5 h-4 w-px bg-slate-800" />
              <button
                type="button"
                title="Mover (W)"
                onClick={() => setGizmoMode("translate")}
                className={`flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-medium transition ${
                  gizmoMode === "translate"
                    ? "bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/40"
                    : "text-slate-300 hover:bg-slate-800"
                }`}
              >
                <Move className="h-3 w-3" /> Mover
              </button>
              <button
                type="button"
                title="Rotar (E)"
                onClick={() => setGizmoMode("rotate")}
                className={`flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-medium transition ${
                  gizmoMode === "rotate"
                    ? "bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/40"
                    : "text-slate-300 hover:bg-slate-800"
                }`}
              >
                <RotateCw className="h-3 w-3" /> Rotar
              </button>
              <button
                type="button"
                title="Escalar (R)"
                onClick={() => setGizmoMode("scale")}
                className={`flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-medium transition ${
                  gizmoMode === "scale"
                    ? "bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/40"
                    : "text-slate-300 hover:bg-slate-800"
                }`}
              >
                <Maximize2 className="h-3 w-3" /> Escalar
              </button>
              {gizmoMode !== "off" && (
                <button
                  type="button"
                  title="Desactivar Gizmo (Esc)"
                  onClick={() => setGizmoMode("off")}
                  className="flex cursor-pointer items-center rounded-lg px-1.5 py-1 text-[10.5px] text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

          {/* Cinematic Active Banner */}
          {cinematicBanner && (
            <div className="pointer-events-none absolute top-3 left-1/2 z-30 -translate-x-1/2 rounded-full border border-sky-400/40 bg-slate-950/80 px-4 py-1 text-xs font-medium text-sky-200 backdrop-blur-md">
              🎬 {cinematicBanner}
            </div>
          )}

          {/* Status Toast */}
          {statusMessage && !isPlaying && (
            <div className="absolute bottom-3 left-3 z-30 flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-[11px] text-slate-200 shadow-lg backdrop-blur">
              <span>{statusMessage}</span>
              <button
                className="cursor-pointer text-slate-400 hover:text-white"
                onClick={() => setStatusMessage(null)}
              >
                ×
              </button>
            </div>
          )}

          {/* Drag & Drop Highlight Overlay */}
          {dragHover && (
            <div className="pointer-events-none absolute inset-4 z-40 flex items-center justify-center rounded-2xl border-2 border-dashed border-sky-400 bg-sky-950/50 text-sm font-semibold text-sky-200 backdrop-blur-sm">
              Suelta tus archivos .VRM, .GLB, .VRMA, .WEBM o .ONNX para importarlos al proyecto
            </div>
          )}

          {/* Playable Visual Novel + 3rd Person Overlay */}
          <VisualNovelOverlay
            dialogue={dialogueState}
            backlog={getDialogueBacklog()}
            screenFade={screenFade}
            videoOverlay={videoOverlay}
            controllerMode={currentMode}
            quests={runtimeQuests}
            notifications={notifications}
            showHud={isPlaying}
            onAdvance={advanceDialogue}
            onChoose={chooseDialogue}
            onTalkingChange={setTalking}
            onReturnToStage={toggleThirdPerson}
            onVoiceBlip={playVoiceBlip}
            onChoiceSfx={() => playSfx("select")}
            saveSlots={saveSlots}
            onSaveSlot={saveToSlot}
            onLoadSlot={loadFromSlot}
            onDeleteSlot={deleteSaveSlot}
            onRefreshSaves={refreshSaveSlots}
          />
        </main>
      </div>

      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />
      <TemplatePickerModal open={templatesOpen} onClose={() => setTemplatesOpen(false)} />
      <UpdateModal
        open={updatesOpen}
        onClose={() => setUpdatesOpen(false)}
        initialUpdate={availableUpdate}
        onUpdateDiscovered={(info) => setAvailableUpdate(info)}
      />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenExport={() => setExportOpen(true)}
        onOpenTemplates={() => setTemplatesOpen(true)}
        onOpenUpdates={() => setUpdatesOpen(true)}
      />
    </div>
  );
};

export const App: React.FC = () => (
  <EngineProvider>
    <StudioShell />
  </EngineProvider>
);
