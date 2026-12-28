import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BrainCircuit,
  Clapperboard,
  FolderOpen,
  Gamepad2,
  MessageSquare,
  Package,
  Play,
  Save,
  Sparkles,
  Square,
  Sun,
  UserCog
} from "lucide-react";
import type {
  AspectRatioPreset,
  CameraPresetName,
  ControllerMode,
  DialogueChoice,
  GameVariableValue,
  QualityPreset,
  QuestDefinition,
  ScreenFadeMode,
  VRMStageProject
} from "@vrmstage/project-schema";
import { validateProject } from "@vrmstage/project-schema";
import {
  VRMStageEngine,
  type DialogueDisplayState,
  type EnvironmentStats,
  type FsmStateChangeEvent,
  type GameNotification,
  type NeuralTelemetryEvent
} from "@vrmstage/engine-core";
import { useProjectStore, type StudioTab } from "./store/useProjectStore";
import { PlatformBridge } from "./platform/PlatformBridge";
import { CharacterStudioPanel } from "./components/CharacterStudioPanel";
import { AssetLibraryPanel } from "./components/AssetLibraryPanel";
import { LightingPhysicsPanel } from "./components/LightingPhysicsPanel";
import { CinematicChainPanel } from "./components/CinematicChainPanel";
import { DialogueHybridPanel } from "./components/DialogueHybridPanel";
import { GameplayAiPanel } from "./components/GameplayAiPanel";
import { VisualNovelOverlay } from "./components/VisualNovelOverlay";
import { ExportModal } from "./components/ExportModal";

const STUDIO_TABS: { id: StudioTab; label: string; icon: React.ReactNode }[] = [
  { id: "character", label: "Avatar", icon: <UserCog className="h-3.5 w-3.5" /> },
  { id: "assets", label: "Recursos", icon: <FolderOpen className="h-3.5 w-3.5" /> },
  { id: "lighting", label: "Escena/FX", icon: <Sun className="h-3.5 w-3.5" /> },
  { id: "cinematics", label: "Cinemát.", icon: <Clapperboard className="h-3.5 w-3.5" /> },
  { id: "dialogue", label: "Diálogos", icon: <MessageSquare className="h-3.5 w-3.5" /> },
  { id: "gameplay", label: "Lógica/IA", icon: <BrainCircuit className="h-3.5 w-3.5" /> }
];

export const App: React.FC = () => {
  const {
    project,
    activeTab,
    selectedCharacterId,
    isPlaying,
    fps,
    statusMessage,
    setActiveTab,
    setPlaying,
    setFps,
    setStatusMessage,
    loadProject,
    updateMetaTitle,
    updateRenderSettings,
    addAsset,
    updateCharacter,
    setCharacterControllerMode
  } = useProjectStore();

  const viewportRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<VRMStageEngine | null>(null);
  const openProjectInputRef = useRef<HTMLInputElement>(null);

  const [dialogueState, setDialogueState] = useState<DialogueDisplayState>({
    active: false,
    speakerName: "",
    text: "",
    choices: []
  });
  const [screenFade, setScreenFade] = useState<ScreenFadeMode>("none");
  const [videoOverlay, setVideoOverlay] = useState<{ active: boolean; url?: string }>({
    active: false
  });
  const [cinematicBanner, setCinematicBanner] = useState<string | null>(null);
  const [dragHover, setDragHover] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // Phase 2 live telemetry & gameplay state
  const [runtimeVars, setRuntimeVars] = useState<Record<string, GameVariableValue>>({});
  const [runtimeQuests, setRuntimeQuests] = useState<QuestDefinition[]>([]);
  const [notifications, setNotifications] = useState<GameNotification[]>([]);
  const [fsmStates, setFsmStates] = useState<Record<string, FsmStateChangeEvent>>({});
  const [neuralTelemetry, setNeuralTelemetry] = useState<Record<string, NeuralTelemetryEvent>>({});
  const [environmentStats, setEnvironmentStats] = useState<EnvironmentStats | null>(null);

  const activeScene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  const activeChar =
    activeScene?.characters.find((c) => c.id === selectedCharacterId) ?? activeScene?.characters[0];
  const currentMode: ControllerMode = activeChar?.controllerMode ?? "vn_stage";

  // Boot GPU Engine once
  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    const engine = new VRMStageEngine(container);
    engineRef.current = engine;

    const unsubs = [
      engine.events.on("fps", (value) => setFps(value)),
      engine.events.on("dialogueState", (state) => setDialogueState(state)),
      engine.events.on("screenFade", (fade) => setScreenFade(fade)),
      engine.events.on("videoOverlay", (v) => setVideoOverlay(v)),
      engine.events.on("cinematicProgress", (p) => {
        setCinematicBanner(
          p.active ? `Cinemática (${p.stepIndex + 1}/${p.totalSteps}): ${p.stepLabel ?? ""}` : null
        );
      }),
      engine.events.on("controllerModeChanged", ({ characterId, mode }) => {
        setCharacterControllerMode(characterId, mode);
      }),
      engine.events.on("variablesChanged", (vars) => setRuntimeVars(vars)),
      engine.events.on("questsChanged", (quests) => setRuntimeQuests(quests)),
      engine.events.on("gameNotification", (notif) => {
        setNotifications((prev) => [...prev.slice(-2), notif]);
        setTimeout(() => {
          setNotifications((prev) => prev.filter((item) => item.id !== notif.id));
        }, 3200);
      }),
      engine.events.on("fsmStateChanged", (evt) => {
        setFsmStates((prev) => ({ ...prev, [evt.characterId]: evt }));
      }),
      engine.events.on("neuralTelemetry", (evt) => {
        setNeuralTelemetry((prev) => ({ ...prev, [evt.behaviorId]: evt }));
      }),
      engine.events.on("environmentStats", (stats) => setEnvironmentStats(stats)),
      engine.events.on("error", ({ scope, message }) => {
        setStatusMessage(`[${scope}] ${message}`);
      })
    ];

    engine.syncProject(useProjectStore.getState().project, true);

    return () => {
      unsubs.forEach((u) => u());
      engine.dispose();
      engineRef.current = null;
    };
  }, [setCharacterControllerMode, setFps, setStatusMessage]);

  // Keep Engine synchronized whenever store project changes
  useEffect(() => {
    engineRef.current?.syncProject(project, false);
  }, [project]);

  const handleTogglePlay = () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (isPlaying) {
      engine.stopPlayback();
      if (activeChar) {
        engine.setControllerMode("vn_stage", activeChar.id);
      }
      setPlaying(false);
    } else {
      setPlaying(true);
      if (activeChar) {
        engine.setControllerMode("vn_stage", activeChar.id);
      }
      engine.resetGameplayState();
      engine.startDialogue();
    }
  };

  const handleToggleThirdPerson = () => {
    const engine = engineRef.current;
    if (!engine || !activeChar) return;
    const nextMode: ControllerMode = currentMode === "third_person" ? "vn_stage" : "third_person";
    engine.stopPlayback();
    setPlaying(false);
    engine.setControllerMode(nextMode, activeChar.id);
    setStatusMessage(
      nextMode === "third_person"
        ? "Modo Exploración 3ª Persona activo (WASD + Shift + Espacio)"
        : "Modo Escenario VN restaurado."
    );
  };

  const handleQuickCamera = (preset: CameraPresetName) => {
    engineRef.current?.applyCameraShot({
      preset,
      targetCharacterId: activeChar?.id
    });
  };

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

  const handleOpenProjectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as VRMStageProject;
      const errors = validateProject(parsed).filter((i) => i.severity === "error");
      if (errors.length > 0) {
        setStatusMessage(`Proyecto inválido: ${errors[0].message}`);
      } else {
        loadProject(parsed);
        setStatusMessage(`Proyecto abierto: ${parsed.meta.title}`);
      }
    } catch (err) {
      setStatusMessage(`Error al abrir JSON: ${String(err)}`);
    }
    e.target.value = "";
  };

  const handleTalkingChange = useCallback((speakerId: string | undefined, talking: boolean) => {
    engineRef.current?.setTalking(speakerId, talking);
  }, []);

  const handleAdvanceDialogue = useCallback(() => {
    engineRef.current?.advanceDialogue();
  }, []);

  const handleChooseDialogue = useCallback((choice: DialogueChoice) => {
    engineRef.current?.chooseDialogue(choice);
  }, []);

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
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-500/20 to-indigo-500/20 px-2.5 py-1 ring-1 ring-sky-400/30">
            <Sparkles className="h-4 w-4 text-sky-400" />
            <span className="text-xs font-extrabold tracking-wide text-sky-200">VRMStage</span>
          </div>
          <input
            value={project.meta.title}
            onChange={(e) => updateMetaTitle(e.target.value)}
            className="w-44 rounded bg-transparent px-1.5 py-1 text-xs font-medium text-slate-200 outline-none hover:bg-slate-800/70 focus:bg-slate-800"
            title="Título del proyecto"
          />
        </div>

        {/* Play / 3rd Person / Quick Camera Controls */}
        <div className="flex items-center gap-1.5">
          <button
            className={isPlaying ? "studio-btn border-rose-500/60 bg-rose-500/20 text-rose-200" : "studio-btn-primary"}
            onClick={handleTogglePlay}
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
            onClick={handleToggleThirdPerson}
            title="Alternar controlador 3ª persona WASD"
          >
            <Gamepad2 className="h-3.5 w-3.5" /> 3ª Persona
          </button>

          <div className="mx-1 hidden h-5 w-px bg-slate-800 md:block" />

          <div className="hidden items-center gap-1 md:flex">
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
                onClick={() => handleQuickCamera(preset)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* GPU Resolution / Quality / Save / Export */}
        <div className="flex items-center gap-1.5">
          <select
            className="studio-input w-20 py-1 text-[11px]"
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
            className="studio-input w-20 py-1 text-[11px]"
            title="Calidad GPU"
            value={project.renderSettings.quality}
            onChange={(e) => updateRenderSettings({ quality: e.target.value as QualityPreset })}
          >
            <option value="high">Alta</option>
            <option value="medium">Media</option>
            <option value="low">Baja</option>
          </select>

          <span className="hidden rounded bg-slate-950 px-2 py-1 font-mono text-[10px] text-emerald-400 lg:inline">
            {fps} FPS
          </span>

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
            onClick={() => openProjectInputRef.current?.click()}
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
          <button className="studio-btn" onClick={() => setExportOpen(true)}>
            <Package className="h-3.5 w-3.5 text-sky-400" /> Exportar
          </button>
        </div>
      </header>

      {/* MAIN STUDIO WORKSPACE */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT STUDIO SIDEBAR (Hidden during Playtest for immersive preview) */}
        {!isPlaying && (
          <aside className="flex w-[360px] shrink-0 flex-col border-r border-slate-800/90 bg-slate-950/95">
            {/* Tabs */}
            <nav className="grid grid-cols-6 border-b border-slate-800 bg-slate-900/70 p-1">
              {STUDIO_TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[9.5px] font-medium transition cursor-pointer ${
                    activeTab === t.id
                      ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40"
                      : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                  }`}
                >
                  {t.icon}
                  <span className="truncate">{t.label}</span>
                </button>
              ))}
            </nav>

            {/* Active Studio Panel */}
            <div className="min-h-0 flex-1 overflow-hidden">
              {activeTab === "character" && <CharacterStudioPanel />}
              {activeTab === "assets" && <AssetLibraryPanel />}
              {activeTab === "lighting" && (
                <LightingPhysicsPanel environmentStats={environmentStats} />
              )}
              {activeTab === "cinematics" && <CinematicChainPanel engineRef={engineRef} />}
              {activeTab === "dialogue" && <DialogueHybridPanel />}
              {activeTab === "gameplay" && (
                <GameplayAiPanel
                  engineRef={engineRef}
                  runtimeVars={runtimeVars}
                  runtimeQuests={runtimeQuests}
                  fsmStates={fsmStates}
                  neuralTelemetry={neuralTelemetry}
                />
              )}
            </div>
          </aside>
        )}

        {/* CENTER 3D GPU VIEWPORT */}
        <main className="relative flex flex-1 items-center justify-center overflow-hidden bg-black">
          <div ref={viewportRef} className="flex h-full w-full items-center justify-center" />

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
                className="text-slate-400 hover:text-white cursor-pointer"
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
            backlog={engineRef.current?.dialogueRunner.getBacklog() ?? []}
            screenFade={screenFade}
            videoOverlay={videoOverlay}
            controllerMode={currentMode}
            quests={runtimeQuests}
            notifications={notifications}
            showHud={isPlaying}
            onAdvance={handleAdvanceDialogue}
            onChoose={handleChooseDialogue}
            onTalkingChange={handleTalkingChange}
            onReturnToStage={handleToggleThirdPerson}
          />
        </main>
      </div>

      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />
    </div>
  );
};
