import React, { useCallback, useEffect, useRef, useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import type { ControllerMode, VRMStageProject } from "@vrmstage/project-schema";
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
import { EngineMenuBar } from "./components/engine/EngineMenuBar";
import { EngineToolbar } from "./components/engine/EngineToolbar";
import { SceneHierarchyPanel } from "./components/engine/SceneHierarchyPanel";
import { BottomEngineDock } from "./components/engine/BottomEngineDock";
import { ViewportOverlayControls } from "./components/engine/ViewportOverlayControls";
import { EngineTutorialModal } from "./components/engine/EngineTutorialModal";
import { EngineStatusBar } from "./components/engine/EngineStatusBar";
import {
  clampLayout,
  loadWorkspaceLayout,
  resetWorkspaceLayout,
  saveWorkspaceLayout,
  type WorkspaceLayoutState
} from "./store/workspaceLayout";
import {
  hasCompletedTutorial,
  markTutorialCompleted,
  type TutorialAnchorId
} from "./onboarding/tutorialSteps";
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
    gizmoMode,
    gizmoTargetKind,
    gizmoSpace,
    gizmoSnapEnabled,
    gizmoTranslateSnap,
    gizmoRotateSnapDeg,
    gizmoScaleSnap,
    gizmoSize,
    cameraFov,
    cameraSpeed,
    consoleLogs,
    aiSimulationActive,
    lastAutosavedAt,
    setActiveTab,
    setStatusMessage,
    undo,
    redo,
    setGizmoMode,
    setGizmoTargetKind,
    toggleGizmoSpace,
    toggleGizmoSnap,
    setGizmoTranslateSnap,
    setGizmoRotateSnapDeg,
    setGizmoScaleSnap,
    setGizmoSize,
    setCameraFov,
    setCameraSpeed,
    loadProject,
    updateMetaTitle,
    updateRenderSettings,
    addScene,
    duplicateActiveScene,
    removeScene,
    addAsset,
    addCharacter,
    duplicateCharacter,
    removeCharacter,
    updateCharacter,
    duplicateAttachment,
    removeAttachment
  } = useProjectStore();

  const {
    viewportRef,
    dialogueState,
    screenFade,
    videoOverlay,
    cinematicBanner,
    runtimeQuests,
    notifications,
    renderStats,
    audioMuted,
    showColliderHelpers,
    showGrid,
    saveSlots,
    togglePlay,
    toggleThirdPerson,
    toggleAiSimulation,
    resetGameplayState,
    applyQuickCamera,
    focusSelected,
    setTalking,
    advanceDialogue,
    chooseDialogue,
    getDialogueBacklog,
    syncResetCamera,
    toggleAudioMute,
    setShowColliderHelpers,
    setShowGrid,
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
  const [tutorialDone, setTutorialDone] = useState<boolean>(() => hasCompletedTutorial());
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(() => !hasCompletedTutorial());
  const [tutorialAnchor, setTutorialAnchor] = useState<TutorialAnchorId | null>(null);
  const [appVersion, setAppVersion] = useState("0.1.0");
  const [availableUpdate, setAvailableUpdate] = useState<AvailableUpdateInfo | null>(null);
  const [autosaveCandidate, setAutosaveCandidate] = useState<EditorAutosavePayload | null>(() =>
    loadProjectAutosave()
  );
  const [layout, setLayout] = useState<WorkspaceLayoutState>(() => loadWorkspaceLayout());

  // Sync persisted grid setting into Engine on mount
  useEffect(() => {
    setShowGrid(layout.showGrid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist workspace layout changes
  useEffect(() => {
    saveWorkspaceLayout(layout);
  }, [layout]);

  const updateLayout = useCallback((patch: Partial<WorkspaceLayoutState>) => {
    setLayout((prev) => clampLayout({ ...prev, ...patch }));
  }, []);

  const handleToggleGrid = useCallback(() => {
    setLayout((prev) => {
      const nextGrid = !prev.showGrid;
      setShowGrid(nextGrid);
      return { ...prev, showGrid: nextGrid };
    });
  }, [setShowGrid]);

  const handleResetLayout = useCallback(() => {
    const reset = resetWorkspaceLayout();
    setLayout(reset);
    setShowGrid(reset.showGrid);
    setStatusMessage("Diseño del motor restablecido.");
  }, [setShowGrid, setStatusMessage]);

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
  const activeAttachment =
    gizmoTargetKind === "attachment" && selectedAttachmentId
      ? activeChar?.attachments.find((a) => a.id === selectedAttachmentId) ?? null
      : null;
  const currentMode: ControllerMode = activeChar?.controllerMode ?? "vn_stage";
  const activePanel = getPanelDescriptor(activeTab);
  const errorCount = consoleLogs.filter((l) => l.level === "error").length;

  const selectionLabel = activeAttachment
    ? `${activeChar?.name ?? "Avatar"} › ${activeAttachment.name}`
    : activeChar?.name ?? "Ninguno";
  const selectionPosition: [number, number, number] | null = activeAttachment
    ? activeAttachment.position
    : activeChar?.position ?? null;

  const handleDuplicateSelected = useCallback(() => {
    if (!activeChar) return;
    if (gizmoTargetKind === "attachment" && selectedAttachmentId) {
      duplicateAttachment(activeChar.id, selectedAttachmentId);
    } else {
      duplicateCharacter(activeChar.id);
    }
  }, [activeChar, duplicateAttachment, duplicateCharacter, gizmoTargetKind, selectedAttachmentId]);

  const handleDeleteSelected = useCallback(() => {
    if (!activeChar) return;
    if (gizmoTargetKind === "attachment" && selectedAttachmentId) {
      removeAttachment(activeChar.id, selectedAttachmentId);
      setGizmoTargetKind("character");
      setStatusMessage("Accesorio eliminado.");
    } else if (activeScene && activeScene.characters.length > 1) {
      removeCharacter(activeChar.id);
      setStatusMessage(`Personaje eliminado: ${activeChar.name}`);
    }
  }, [
    activeChar,
    activeScene,
    gizmoTargetKind,
    removeAttachment,
    removeCharacter,
    selectedAttachmentId,
    setGizmoTargetKind,
    setStatusMessage
  ]);

  // Drag-resize handlers for docks
  const startResize = useCallback(
    (kind: "hierarchy" | "inspector" | "bottom", startEvent: React.PointerEvent) => {
      startEvent.preventDefault();
      const startX = startEvent.clientX;
      const startY = startEvent.clientY;
      const startLayout = layout;

      const onMove = (ev: PointerEvent) => {
        if (kind === "hierarchy") {
          updateLayout({ hierarchyWidth: startLayout.hierarchyWidth + (ev.clientX - startX) });
        } else if (kind === "inspector") {
          updateLayout({ inspectorWidth: startLayout.inspectorWidth + (startX - ev.clientX) });
        } else {
          updateLayout({ bottomHeight: startLayout.bottomHeight + (startY - ev.clientY) });
        }
      };
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [layout, updateLayout]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (e.key === "F1") {
        e.preventDefault();
        setTutorialOpen(true);
        return;
      }
      if (mod && key === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (mod && key === "b") {
        e.preventDefault();
        updateLayout({ showInspector: !layout.showInspector });
        return;
      }
      if (isTypingTarget(e.target)) return;

      if (mod && key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
      }
      if (mod && ((key === "z" && e.shiftKey) || key === "y")) {
        e.preventDefault();
        redo();
        return;
      }

      if (paletteOpen || exportOpen || templatesOpen || tutorialOpen || isPlaying) return;

      if (mod && key === "d") {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }

      if (!mod && currentMode !== "third_person") {
        if (key === "q" || key === "escape") {
          setGizmoMode("off");
        } else if (key === "w") {
          setGizmoMode("translate");
        } else if (key === "e") {
          setGizmoMode("rotate");
        } else if (key === "r") {
          setGizmoMode("scale");
        } else if (key === "x") {
          toggleGizmoSpace();
        } else if (key === "g") {
          toggleGizmoSnap();
        } else if (key === "f") {
          focusSelected();
        } else if (key === "delete") {
          handleDeleteSelected();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    currentMode,
    exportOpen,
    focusSelected,
    handleDeleteSelected,
    handleDuplicateSelected,
    isPlaying,
    layout.showInspector,
    paletteOpen,
    redo,
    setGizmoMode,
    templatesOpen,
    toggleGizmoSnap,
    toggleGizmoSpace,
    tutorialOpen,
    undo,
    updateLayout
  ]);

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

  const handleSaveProject = async () => {
    const saved = await PlatformBridge.saveProjectJson(project);
    setStatusMessage(`Proyecto guardado: ${saved}`);
  };

  const handleOpenProjectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    loadProjectFromJsonText(await file.text());
    e.target.value = "";
  };

  const handleCloseTutorial = useCallback((dontShowAgain: boolean) => {
    markTutorialCompleted(dontShowAgain);
    setTutorialDone(dontShowAgain);
    setTutorialOpen(false);
    setTutorialAnchor(null);
  }, []);

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden bg-[#0b0e14] text-slate-100"
      onDragOver={(e) => {
        e.preventDefault();
        setDragHover(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragHover(false);
      }}
      onDrop={handleGlobalDrop}
    >
      <input
        ref={openProjectInputRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={handleOpenProjectFile}
      />

      {/* TOP APPLICATION MENU BAR */}
      <EngineMenuBar
        projectTitle={project.meta.title}
        onTitleChange={updateMetaTitle}
        lastAutosavedAt={lastAutosavedAt}
        appVersion={appVersion}
        availableUpdate={availableUpdate}
        canUndo={canUndo}
        canRedo={canRedo}
        undoLabel={undoLabel}
        redoLabel={redoLabel}
        hasSelection={Boolean(activeChar)}
        canRemoveScene={project.scenes.length > 1}
        gizmoSpace={gizmoSpace}
        gizmoSnapEnabled={gizmoSnapEnabled}
        showGrid={showGrid}
        showColliderHelpers={showColliderHelpers}
        showHierarchy={layout.showHierarchy}
        showInspector={layout.showInspector}
        showBottomDock={layout.showBottomDock}
        showViewportStats={layout.showViewportStats}
        tutorialActive={tutorialOpen && tutorialAnchor === "menubar"}
        onOpenProject={() => void handleOpenProjectClick()}
        onSaveProject={() => void handleSaveProject()}
        onOpenTemplates={() => setTemplatesOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        onUndo={undo}
        onRedo={redo}
        onDuplicateSelected={handleDuplicateSelected}
        onDeleteSelected={handleDeleteSelected}
        onAddScene={() => addScene()}
        onDuplicateScene={duplicateActiveScene}
        onRemoveScene={() => removeScene(project.activeSceneId)}
        onAddCharacter={() => addCharacter()}
        onFocusSelected={focusSelected}
        onToggleGizmoSpace={toggleGizmoSpace}
        onToggleGizmoSnap={toggleGizmoSnap}
        onToggleGrid={handleToggleGrid}
        onToggleColliders={() => setShowColliderHelpers(!showColliderHelpers)}
        onToggleHierarchy={() => updateLayout({ showHierarchy: !layout.showHierarchy })}
        onToggleInspector={() => updateLayout({ showInspector: !layout.showInspector })}
        onToggleBottomDock={() => updateLayout({ showBottomDock: !layout.showBottomDock })}
        onToggleStats={() => updateLayout({ showViewportStats: !layout.showViewportStats })}
        onResetLayout={handleResetLayout}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenTutorial={() => setTutorialOpen(true)}
        onOpenUpdates={() => setUpdatesOpen(true)}
      />

      {/* MAIN ENGINE TOOLBAR */}
      <EngineToolbar
        gizmoMode={gizmoMode}
        gizmoTargetKind={gizmoTargetKind}
        gizmoSpace={gizmoSpace}
        gizmoSnapEnabled={gizmoSnapEnabled}
        gizmoTranslateSnap={gizmoTranslateSnap}
        gizmoRotateSnapDeg={gizmoRotateSnapDeg}
        gizmoScaleSnap={gizmoScaleSnap}
        gizmoSize={gizmoSize}
        hasSelectedAttachment={Boolean(selectedAttachmentId)}
        hasSelection={Boolean(activeChar)}
        canUndo={canUndo}
        canRedo={canRedo}
        undoLabel={undoLabel}
        redoLabel={redoLabel}
        isPlaying={isPlaying}
        isThirdPerson={currentMode === "third_person"}
        aiSimulationActive={aiSimulationActive}
        aspectRatio={project.renderSettings.aspectRatio}
        quality={project.renderSettings.quality}
        audioMuted={audioMuted}
        toolbarTutorialActive={tutorialOpen && tutorialAnchor === "toolbar"}
        playTutorialActive={tutorialOpen && tutorialAnchor === "play-controls"}
        onSetGizmoMode={setGizmoMode}
        onSetGizmoTargetKind={setGizmoTargetKind}
        onToggleGizmoSpace={toggleGizmoSpace}
        onToggleGizmoSnap={toggleGizmoSnap}
        onSetGizmoTranslateSnap={setGizmoTranslateSnap}
        onSetGizmoRotateSnapDeg={setGizmoRotateSnapDeg}
        onSetGizmoScaleSnap={setGizmoScaleSnap}
        onSetGizmoSize={setGizmoSize}
        onFocusSelected={focusSelected}
        onDuplicateSelected={handleDuplicateSelected}
        onUndo={undo}
        onRedo={redo}
        onTogglePlay={togglePlay}
        onToggleThirdPerson={toggleThirdPerson}
        onToggleAiSimulation={toggleAiSimulation}
        onResetGameplay={resetGameplayState}
        onApplyCameraPreset={applyQuickCamera}
        onChangeAspectRatio={(aspectRatio) => updateRenderSettings({ aspectRatio })}
        onChangeQuality={(quality) => updateRenderSettings({ quality })}
        onToggleAudioMute={toggleAudioMute}
        onOpenExport={() => setExportOpen(true)}
      />

      {/* Autosave Recovery Banner */}
      {autosaveCandidate && !isPlaying && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-500/35 bg-amber-950/45 px-4 py-1 text-[11px] text-amber-100">
          <span>
            Se encontró una sesión autoguardada de{" "}
            <strong>{autosaveCandidate.project.meta.title}</strong> (
            {new Date(autosaveCandidate.savedAt).toLocaleString()}).
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className="studio-btn border-amber-400/60 bg-amber-500/20 py-0.5 text-[10.5px] text-amber-100 hover:bg-amber-500/35"
              onClick={() => {
                loadProject(autosaveCandidate.project);
                syncResetCamera(autosaveCandidate.project);
                setAutosaveCandidate(null);
                setStatusMessage(
                  `Sesión autoguardada restaurada: ${autosaveCandidate.project.meta.title}`
                );
              }}
            >
              Restaurar
            </button>
            <button
              type="button"
              className="studio-btn py-0.5 text-[10.5px]"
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

      {/* 4-PANE ENGINE WORKSPACE */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT DOCK: SCENE HIERARCHY */}
        {!isPlaying && layout.showHierarchy && (
          <>
            <div style={{ width: layout.hierarchyWidth }} className="hidden h-full shrink-0 md:block">
              <SceneHierarchyPanel
                tutorialActive={tutorialOpen && tutorialAnchor === "hierarchy"}
                onCollapse={() => updateLayout({ showHierarchy: false })}
              />
            </div>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Redimensionar panel de Jerarquía"
              onPointerDown={(e) => startResize("hierarchy", e)}
              className="engine-resize-v hidden md:block"
            />
          </>
        )}

        {/* CENTER COLUMN: VIEWPORT + BOTTOM DOCK */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black">
            <div ref={viewportRef} className="flex h-full w-full items-center justify-center" />

            {/* Viewport Overlays */}
            {!isPlaying && (
              <ViewportOverlayControls
                sceneName={activeScene?.name ?? "Escena"}
                selectionLabel={selectionLabel}
                selectionPosition={selectionPosition}
                gizmoMode={gizmoMode}
                gizmoSpace={gizmoSpace}
                gizmoSnapEnabled={gizmoSnapEnabled}
                showGrid={showGrid}
                showColliderHelpers={showColliderHelpers}
                showStats={layout.showViewportStats}
                fps={fps}
                renderStats={renderStats}
                cameraFov={cameraFov}
                cameraSpeed={cameraSpeed}
                tutorialActive={tutorialOpen && tutorialAnchor === "viewport"}
                onToggleGrid={handleToggleGrid}
                onToggleColliders={() => setShowColliderHelpers(!showColliderHelpers)}
                onToggleStats={() => updateLayout({ showViewportStats: !layout.showViewportStats })}
                onSetCameraFov={setCameraFov}
                onSetCameraSpeed={setCameraSpeed}
                onFocusSelected={focusSelected}
                onResetCamera={() => syncResetCamera(project)}
              />
            )}

            {/* Cinematic Active Banner */}
            {cinematicBanner && (
              <div className="pointer-events-none absolute top-11 left-1/2 z-30 -translate-x-1/2 rounded-full border border-sky-400/40 bg-slate-950/85 px-4 py-1 text-xs font-medium text-sky-200 backdrop-blur-md">
                {cinematicBanner}
              </div>
            )}

            {/* Status Toast */}
            {statusMessage && !isPlaying && (
              <div className="absolute bottom-2.5 left-2.5 z-30 flex max-w-md items-center gap-2 rounded-md border border-[#2d3749] bg-[#111620]/92 px-2.5 py-1 text-[10.5px] text-slate-200 shadow-lg backdrop-blur">
                <span className="truncate">{statusMessage}</span>
                <button
                  type="button"
                  aria-label="Cerrar notificación"
                  className="cursor-pointer text-slate-400 hover:text-white"
                  onClick={() => setStatusMessage(null)}
                >
                  ×
                </button>
              </div>
            )}

            {/* Drag & Drop Highlight Overlay */}
            {dragHover && (
              <div className="pointer-events-none absolute inset-3 z-40 flex items-center justify-center rounded-xl border-2 border-dashed border-sky-400 bg-sky-950/55 text-sm font-semibold text-sky-200 backdrop-blur-sm">
                Suelta tus archivos .VRM, .GLB, .VRMA, .WEBM, audio u .ONNX para importarlos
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

          {/* BOTTOM DOCK: CONSOLE / ASSETS / SHORTCUTS */}
          {!isPlaying && layout.showBottomDock && (
            <>
              <div
                role="separator"
                aria-orientation="horizontal"
                aria-label="Redimensionar panel inferior"
                onPointerDown={(e) => startResize("bottom", e)}
                className="engine-resize-h"
              />
              <div style={{ height: layout.bottomHeight }} className="shrink-0">
                <BottomEngineDock
                  activeTab={layout.bottomTab}
                  tutorialActive={tutorialOpen && tutorialAnchor === "bottom-dock"}
                  onChangeTab={(bottomTab) => updateLayout({ bottomTab })}
                  onCollapse={() => updateLayout({ showBottomDock: false })}
                />
              </div>
            </>
          )}
        </div>

        {/* RIGHT DOCK: INSPECTOR */}
        {!isPlaying && layout.showInspector && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Redimensionar Inspector"
              onPointerDown={(e) => startResize("inspector", e)}
              className="engine-resize-v hidden lg:block"
            />
            <aside
              data-tutorial-anchor="inspector"
              style={{ width: layout.inspectorWidth }}
              className={`flex h-full shrink-0 flex-col border-l border-[#242b38] bg-[#10141c] ${
                tutorialOpen && tutorialAnchor === "inspector" ? "tutorial-anchor-active" : ""
              }`}
            >
              {/* Inspector Header */}
              <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#222936] bg-[#141923] px-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-slate-200 uppercase">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                  <span>Inspector</span>
                </div>
                <button
                  type="button"
                  title="Ocultar Inspector (Ctrl+B)"
                  aria-label="Ocultar Inspector"
                  onClick={() => updateLayout({ showInspector: false })}
                  className="engine-tool-btn p-1 text-slate-400"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              {/* Registry-driven Tabs */}
              <nav
                aria-label="Módulos del Inspector"
                className="grid shrink-0 grid-cols-6 border-b border-[#222936] bg-[#0e1219] p-1"
              >
                {STUDIO_PANEL_REGISTRY.map((panel) => (
                  <button
                    key={panel.id}
                    type="button"
                    onClick={() => setActiveTab(panel.id)}
                    title={`${panel.label} (${panel.shortcut})`}
                    className={`flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded py-1.5 text-[9.5px] font-medium transition ${
                      activeTab === panel.id
                        ? "bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/45"
                        : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                    }`}
                  >
                    {panel.icon}
                    <span className="truncate">{panel.shortLabel}</span>
                  </button>
                ))}
              </nav>

              {/* Active Inspector Module */}
              <div className="min-h-0 flex-1 overflow-hidden">{activePanel.render()}</div>
            </aside>
          </>
        )}
      </div>

      {/* BOTTOM STATUS BAR */}
      <EngineStatusBar
        isPlaying={isPlaying}
        isThirdPerson={currentMode === "third_person"}
        sceneName={activeScene?.name ?? "Escena"}
        selectionLabel={selectionLabel}
        gizmoMode={gizmoMode}
        gizmoSpace={gizmoSpace}
        gizmoSnapEnabled={gizmoSnapEnabled}
        fps={fps}
        errorCount={errorCount}
        onOpenConsole={() => updateLayout({ showBottomDock: true, bottomTab: "console" })}
        onOpenTutorial={() => setTutorialOpen(true)}
      />

      {/* MODALS */}
      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />
      <TemplatePickerModal open={templatesOpen} onClose={() => setTemplatesOpen(false)} />
      <UpdateModal
        open={updatesOpen}
        onClose={() => setUpdatesOpen(false)}
        initialUpdate={availableUpdate}
        onUpdateDiscovered={(info) => setAvailableUpdate(info)}
      />
      <EngineTutorialModal
        open={tutorialOpen}
        initialCompleted={tutorialDone}
        onClose={handleCloseTutorial}
        onActiveAnchorChange={setTutorialAnchor}
      />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenExport={() => setExportOpen(true)}
        onOpenTemplates={() => setTemplatesOpen(true)}
        onOpenUpdates={() => setUpdatesOpen(true)}
        onOpenTutorial={() => setTutorialOpen(true)}
        onResetLayout={handleResetLayout}
        onToggleHierarchy={() => updateLayout({ showHierarchy: !layout.showHierarchy })}
        onToggleInspector={() => updateLayout({ showInspector: !layout.showInspector })}
        onToggleBottomDock={() => updateLayout({ showBottomDock: !layout.showBottomDock })}
        onToggleStats={() => updateLayout({ showViewportStats: !layout.showViewportStats })}
        onToggleGrid={handleToggleGrid}
      />
    </div>
  );
};

export const App: React.FC = () => (
  <EngineProvider>
    <StudioShell />
  </EngineProvider>
);
