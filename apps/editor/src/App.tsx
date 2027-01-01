import React, { useCallback, useEffect, useRef, useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import type { ControllerMode, VRMStageProject } from "@vrmstage/project-schema";
import { validateProject } from "@vrmstage/project-schema";
import { useProjectStore } from "./store/useProjectStore";
import { PlatformBridge } from "./platform/PlatformBridge";
import { projectRepository } from "./platform/ProjectRepository";
import { EngineProvider, useEngine } from "./context/EngineContext";
import { getPanelDescriptor, STUDIO_PANEL_REGISTRY } from "./patterns/PanelRegistry";
import { VisualNovelOverlay } from "./components/VisualNovelOverlay";
import { CommandPalette } from "./components/CommandPalette";
import { UpdateModal } from "./components/UpdateModal";

const ExportModal = React.lazy(() =>
  import("./components/ExportModal").then((m) => ({ default: m.ExportModal }))
);
const TemplatePickerModal = React.lazy(() =>
  import("./components/TemplatePickerModal").then((m) => ({ default: m.TemplatePickerModal }))
);
const GameSettingsModal = React.lazy(() =>
  import("./components/GameSettingsModal").then((m) => ({ default: m.GameSettingsModal }))
);
import { ProjectHubView } from "./components/hub/ProjectHubView";
import { EngineMenuBar } from "./components/engine/EngineMenuBar";
import { EngineToolbar } from "./components/engine/EngineToolbar";
import { SceneHierarchyPanel } from "./components/engine/SceneHierarchyPanel";
import { BottomEngineDock } from "./components/engine/BottomEngineDock";
import { ViewportOverlayControls } from "./components/engine/ViewportOverlayControls";
import { InspectorTransformHeader } from "./components/engine/InspectorTransformHeader";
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
  checkForUpdates,
  getCurrentAppVersion,
  type AvailableUpdateInfo
} from "./platform/UpdaterService";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable;
}

interface StudioShellProps {
  appVersion: string;
  availableUpdate: AvailableUpdateInfo | null;
  onOpenUpdates: () => void;
}

const StudioShell: React.FC<StudioShellProps> = ({
  appVersion,
  availableUpdate,
  onOpenUpdates
}) => {
  const {
    project,
    assetBlobs,
    activeProjectId,
    isDirty,
    activeTab,
    selectedCharacterId,
    selectedAttachmentId,
    selectedLightId,
    selectedColliderId,
    selectedTriggerId,
    selectedPropId,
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
    markSaved,
    closeProjectToHub,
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
    updateAttachment,
    removeAttachment,
    updateDynamicLight,
    updateCollider,
    updateSceneTrigger,
    duplicateSceneTrigger,
    removeSceneTrigger,
    addSceneProp,
    updateSceneProp,
    duplicateSceneProp,
    removeSceneProp,
    addCameraBookmark,
    removeCameraBookmark
  } = useProjectStore();

  const {
    viewportRef,
    dialogueState,
    screenFade,
    videoOverlay,
    cinematicBanner,
    runtimeVars,
    runtimeQuests,
    runtimeInventory,
    runtimeEquipped,
    battleState,
    nearbyTrigger,
    notifications,
    renderStats,
    audioMuted,
    showColliderHelpers,
    showTriggerHelpers,
    showGrid,
    saveSlots,
    togglePlay,
    playFromHere,
    toggleThirdPerson,
    toggleAiSimulation,
    resetGameplayState,
    applyQuickCamera,
    applyCameraShot,
    snapCameraToView,
    focusSelected,
    captureCameraShot,
    captureThumbnail,
    setTalking,
    advanceDialogue,
    chooseDialogue,
    getDialogueBacklog,
    interactWithNearbyTrigger,
    useInventoryItem,
    toggleEquipItem,
    battleAttack,
    battleUseSkill,
    battleDefend,
    battleUseItem,
    battleFlee,
    closeBattle,
    syncResetCamera,
    toggleAudioMute,
    setShowColliderHelpers,
    setShowTriggerHelpers,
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
  const [gameSettingsOpen, setGameSettingsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [tutorialDone, setTutorialDone] = useState<boolean>(() => hasCompletedTutorial());
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(() => !hasCompletedTutorial());
  const [tutorialAnchor, setTutorialAnchor] = useState<TutorialAnchorId | null>(null);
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

  const handleSaveCurrentProject = useCallback(
    async (silent = false) => {
      const state = useProjectStore.getState();
      if (!state.activeProjectId && !state.project.meta.id) return;
      try {
        const thumbnailDataUrl = captureThumbnail();
        const summary = await projectRepository.saveProject(state.project, {
          assetBlobs: state.assetBlobs,
          thumbnailDataUrl
        });
        markSaved(summary.updatedAt);
        if (!silent) {
          setStatusMessage(`Proyecto guardado: ${summary.title}`);
        }
      } catch (err) {
        setStatusMessage(`Error al guardar proyecto: ${String(err)}`);
      }
    },
    [captureThumbnail, markSaved, setStatusMessage]
  );

  // Debounced silent autosave to IndexedDB when dirty
  useEffect(() => {
    if (!isDirty || !activeProjectId) return;
    const timer = setTimeout(() => {
      void handleSaveCurrentProject(true);
    }, 1500);
    return () => clearTimeout(timer);
  }, [activeProjectId, assetBlobs, handleSaveCurrentProject, isDirty, project]);

  const handleReturnToProjects = useCallback(async () => {
    if (useProjectStore.getState().isDirty) {
      await handleSaveCurrentProject(true);
    }
    closeProjectToHub();
  }, [closeProjectToHub, handleSaveCurrentProject]);

  const handleExportProjectJson = useCallback(async () => {
    const saved = await PlatformBridge.saveProjectJson(project);
    setStatusMessage(`Copia JSON exportada: ${saved}`);
  }, [project, setStatusMessage]);

  const handleExportPortableArchive = useCallback(async () => {
    try {
      const thumb = captureThumbnail();
      const { target, result } = await PlatformBridge.exportPortableProjectArchive(
        project,
        assetBlobs,
        thumb
      );
      setStatusMessage(
        `Respaldo portable exportado: ${target} (${result.assetCount} recurso(s)).`
      );
    } catch (err) {
      setStatusMessage(`Error al exportar respaldo portable: ${String(err)}`);
    }
  }, [assetBlobs, captureThumbnail, project, setStatusMessage]);

  const activeScene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  const activeChar =
    activeScene?.characters.find((c) => c.id === selectedCharacterId) ?? activeScene?.characters[0];
  const activeAttachment =
    gizmoTargetKind === "attachment" && selectedAttachmentId
      ? activeChar?.attachments.find((a) => a.id === selectedAttachmentId) ?? null
      : null;
  const activeLight =
    gizmoTargetKind === "light" && selectedLightId
      ? activeScene?.lighting.dynamicLights.find((l) => l.id === selectedLightId) ?? null
      : null;
  const activeCollider =
    gizmoTargetKind === "collider" && selectedColliderId
      ? activeScene?.physics.colliders.find((c) => c.id === selectedColliderId) ?? null
      : null;
  const activeTrigger =
    gizmoTargetKind === "trigger" && selectedTriggerId
      ? activeScene?.triggers?.find((t) => t.id === selectedTriggerId) ?? null
      : null;
  const activeProp =
    gizmoTargetKind === "prop" && selectedPropId
      ? activeScene?.props?.find((p) => p.id === selectedPropId) ?? null
      : null;
  const currentMode: ControllerMode = activeChar?.controllerMode ?? "vn_stage";
  const activePanel = getPanelDescriptor(activeTab);
  const errorCount = consoleLogs.filter((l) => l.level === "error").length;

  const selectionLabel = activeProp
    ? `Prop › ${activeProp.name}`
    : activeLight
      ? `Luz › ${activeLight.name}`
      : activeCollider
        ? `Colisionador › ${activeCollider.name}`
        : activeTrigger
          ? `Trigger › ${activeTrigger.name}`
          : activeAttachment
            ? `${activeChar?.name ?? "Avatar"} › ${activeAttachment.name}`
            : activeChar?.name ?? "Ninguno";
  const selectionPosition: [number, number, number] | null = activeProp
    ? activeProp.position
    : activeLight
      ? activeLight.position
      : activeCollider
        ? activeCollider.position
        : activeTrigger
          ? activeTrigger.position
          : activeAttachment
            ? activeAttachment.position
            : activeChar?.position ?? null;

  const handleDuplicateSelected = useCallback(() => {
    if (gizmoTargetKind === "prop" && selectedPropId) {
      duplicateSceneProp(selectedPropId);
      return;
    }
    if (gizmoTargetKind === "trigger" && selectedTriggerId) {
      duplicateSceneTrigger(selectedTriggerId);
      return;
    }
    if (!activeChar) return;
    if (gizmoTargetKind === "attachment" && selectedAttachmentId) {
      duplicateAttachment(activeChar.id, selectedAttachmentId);
    } else if (gizmoTargetKind === "character") {
      duplicateCharacter(activeChar.id);
    }
  }, [
    activeChar,
    duplicateAttachment,
    duplicateCharacter,
    duplicateSceneProp,
    duplicateSceneTrigger,
    gizmoTargetKind,
    selectedAttachmentId,
    selectedPropId,
    selectedTriggerId
  ]);

  const handleDeleteSelected = useCallback(() => {
    if (gizmoTargetKind === "prop" && selectedPropId) {
      removeSceneProp(selectedPropId);
      setStatusMessage("Objeto 3D eliminado.");
      return;
    }
    if (gizmoTargetKind === "trigger" && selectedTriggerId) {
      removeSceneTrigger(selectedTriggerId);
      setStatusMessage("Trigger eliminado.");
      return;
    }
    if (!activeChar) return;
    if (gizmoTargetKind === "attachment" && selectedAttachmentId) {
      removeAttachment(activeChar.id, selectedAttachmentId);
      setGizmoTargetKind("character");
      setStatusMessage("Accesorio eliminado.");
    } else if (gizmoTargetKind === "character" && activeScene && activeScene.characters.length > 1) {
      removeCharacter(activeChar.id);
      setStatusMessage(`Personaje eliminado: ${activeChar.name}`);
    }
  }, [
    activeChar,
    activeScene,
    gizmoTargetKind,
    removeAttachment,
    removeCharacter,
    removeSceneProp,
    removeSceneTrigger,
    selectedAttachmentId,
    selectedPropId,
    selectedTriggerId,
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

      if (mod && key === "s") {
        e.preventDefault();
        void handleSaveCurrentProject(false);
        return;
      }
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

      if (paletteOpen || exportOpen || gameSettingsOpen || templatesOpen || tutorialOpen || isPlaying) return;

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
    gameSettingsOpen,
    handleDeleteSelected,
    handleDuplicateSelected,
    handleSaveCurrentProject,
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
        setStatusMessage(`Proyecto importado: ${parsed.meta.title}`);
      }
    } catch (err) {
      setStatusMessage(`Error al abrir JSON: ${String(err)}`);
    }
  };

  const handleOpenProjectClick = () => {
    openProjectInputRef.current?.click();
  };

  const handleOpenProjectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith(".zip")) {
      try {
        const imported = await PlatformBridge.importPortableProjectArchive(file);
        loadProject(imported.project, imported.assetBlobs);
        syncResetCamera(imported.project);
        setStatusMessage(
          `Respaldo portable importado: ${imported.project.meta.title} (${imported.assetBlobs.size} recurso(s))`
        );
      } catch (err) {
        setStatusMessage(`Error al importar archivo .vrmstage.zip: ${String(err)}`);
      }
    } else {
      loadProjectFromJsonText(await file.text());
    }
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
      className="flex h-screen w-screen flex-col overflow-hidden bg-[#0c0e13] text-slate-100"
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
        accept=".json,.zip"
        className="hidden"
        onChange={handleOpenProjectFile}
      />

      {/* TOP APPLICATION MENU BAR */}
      <EngineMenuBar
        projectTitle={project.meta.title}
        onTitleChange={updateMetaTitle}
        isDirty={isDirty}
        lastAutosavedAt={lastAutosavedAt}
        appVersion={appVersion}
        availableUpdate={availableUpdate}
        canUndo={canUndo}
        canRedo={canRedo}
        undoLabel={undoLabel}
        redoLabel={redoLabel}
        hasSelection={Boolean(activeChar || activeLight || activeCollider || activeTrigger || activeProp)}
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
        onReturnToProjects={() => void handleReturnToProjects()}
        onOpenProject={handleOpenProjectClick}
        onSaveProject={() => void handleSaveCurrentProject(false)}
        onExportProjectJson={() => void handleExportProjectJson()}
        onExportPortableArchive={() => void handleExportPortableArchive()}
        onOpenGameSettings={() => setGameSettingsOpen(true)}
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
        onAddProp={() => {
          addSceneProp({ builtinProp: "chest" });
          setActiveTab("lighting");
        }}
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
        onOpenUpdates={onOpenUpdates}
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
        hasSelection={Boolean(activeChar || activeTrigger || activeProp)}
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
        onPlayFromHere={playFromHere}
        onToggleThirdPerson={toggleThirdPerson}
        onToggleAiSimulation={toggleAiSimulation}
        onResetGameplay={resetGameplayState}
        onApplyCameraPreset={applyQuickCamera}
        onChangeAspectRatio={(aspectRatio) => updateRenderSettings({ aspectRatio })}
        onChangeQuality={(quality) => updateRenderSettings({ quality })}
        onToggleAudioMute={toggleAudioMute}
        onOpenExport={() => setExportOpen(true)}
      />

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
                showTriggerHelpers={showTriggerHelpers}
                showStats={layout.showViewportStats}
                fps={fps}
                renderStats={renderStats}
                cameraFov={cameraFov}
                cameraSpeed={cameraSpeed}
                cameraBookmarks={activeScene?.cameraBookmarks ?? []}
                tutorialActive={tutorialOpen && tutorialAnchor === "viewport"}
                onToggleGrid={handleToggleGrid}
                onToggleColliders={() => setShowColliderHelpers(!showColliderHelpers)}
                onToggleTriggers={() => setShowTriggerHelpers(!showTriggerHelpers)}
                onToggleStats={() => updateLayout({ showViewportStats: !layout.showViewportStats })}
                onSetCameraFov={setCameraFov}
                onSetCameraSpeed={setCameraSpeed}
                onFocusSelected={focusSelected}
                onSnapCameraView={snapCameraToView}
                onResetCamera={() => syncResetCamera(project)}
                onCaptureBookmark={() => {
                  const shot = captureCameraShot();
                  if (!shot) return;
                  const nextIndex = (activeScene?.cameraBookmarks?.length ?? 0) + 1;
                  addCameraBookmark(`Cámara ${nextIndex}`, shot);
                  setStatusMessage(`Marcador "Cámara ${nextIndex}" guardado.`);
                }}
                onSelectBookmark={(bm) => {
                  applyCameraShot(bm.shot, 0.55);
                  setStatusMessage(`Cámara: ${bm.name}`);
                }}
                onRemoveBookmark={removeCameraBookmark}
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
              <div className="absolute bottom-2.5 left-2.5 z-30 flex max-w-md items-center gap-2 rounded-md border border-[#2d3442] bg-[#13161e]/92 px-2.5 py-1 text-[10.5px] text-slate-200 shadow-lg backdrop-blur">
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
              <div className="pointer-events-none absolute inset-3 z-40 flex items-center justify-center rounded-xl border-2 border-dashed border-amber-400 bg-amber-950/45 text-sm font-semibold text-amber-100 backdrop-blur-sm">
                Suelta tus archivos .VRM, .GLB, .VRMA, .WEBM, audio u .ONNX para importarlos
              </div>
            )}

            {/* Playable Visual Novel + 3rd Person + RPG Overlay */}
            <VisualNovelOverlay
              dialogue={dialogueState}
              backlog={getDialogueBacklog()}
              screenFade={screenFade}
              videoOverlay={videoOverlay}
              controllerMode={currentMode}
              gameUi={project.gameUi}
              genre={project.meta.genre}
              quests={runtimeQuests}
              variables={runtimeVars}
              items={project.items}
              inventory={runtimeInventory}
              equippedItems={runtimeEquipped}
              battleState={battleState}
              nearbyTrigger={nearbyTrigger}
              notifications={notifications}
              showHud={isPlaying}
              onAdvance={advanceDialogue}
              onChoose={chooseDialogue}
              onTalkingChange={setTalking}
              onReturnToStage={toggleThirdPerson}
              onInteractTrigger={interactWithNearbyTrigger}
              onUseItem={useInventoryItem}
              onToggleEquip={toggleEquipItem}
              onBattleAttack={battleAttack}
              onBattleUseSkill={battleUseSkill}
              onBattleDefend={battleDefend}
              onBattleUseItem={battleUseItem}
              onBattleFlee={battleFlee}
              onBattleClose={closeBattle}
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
              className={`flex h-full shrink-0 flex-col border-l border-[#242934] bg-[#11141c] ${
                tutorialOpen && tutorialAnchor === "inspector" ? "tutorial-anchor-active" : ""
              }`}
            >
              {/* Inspector Header */}
              <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#222732] bg-[#161922] px-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-slate-200 uppercase">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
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

              {/* Fixed Contextual Transform Header */}
              <InspectorTransformHeader
                targetKind={gizmoTargetKind}
                character={activeChar ?? null}
                attachment={activeAttachment}
                light={activeLight}
                collider={activeCollider}
                trigger={activeTrigger}
                propItem={activeProp}
                canDelete={
                  gizmoTargetKind === "prop"
                    ? Boolean(activeProp)
                    : gizmoTargetKind === "trigger"
                      ? Boolean(activeTrigger)
                      : gizmoTargetKind === "attachment"
                        ? Boolean(activeAttachment)
                        : gizmoTargetKind === "character"
                          ? Boolean(activeChar && activeScene && activeScene.characters.length > 1)
                          : false
                }
                onFocus={focusSelected}
                onDuplicate={
                  gizmoTargetKind === "character" ||
                  gizmoTargetKind === "attachment" ||
                  gizmoTargetKind === "trigger" ||
                  gizmoTargetKind === "prop"
                    ? handleDuplicateSelected
                    : undefined
                }
                onDelete={handleDeleteSelected}
                onUpdateCharacter={(updater) => {
                  if (activeChar) updateCharacter(activeChar.id, updater);
                }}
                onUpdateAttachment={(updater) => {
                  if (activeChar && activeAttachment) {
                    updateAttachment(activeChar.id, activeAttachment.id, updater);
                  }
                }}
                onUpdateLight={(updater) => {
                  if (activeLight) updateDynamicLight(activeLight.id, updater);
                }}
                onUpdateCollider={(updater) => {
                  if (activeCollider) updateCollider(activeCollider.id, updater);
                }}
                onUpdateTrigger={(updater) => {
                  if (activeTrigger) updateSceneTrigger(activeTrigger.id, updater);
                }}
                onUpdateProp={(updater) => {
                  if (activeProp) updateSceneProp(activeProp.id, updater);
                }}
              />

              {/* Registry-driven Tabs */}
              <nav
                aria-label="Módulos del Inspector"
                className="grid shrink-0 grid-cols-6 border-b border-[#222732] bg-[#0f1219] p-1"
              >
                {STUDIO_PANEL_REGISTRY.map((panel) => (
                  <button
                    key={panel.id}
                    type="button"
                    onClick={() => setActiveTab(panel.id)}
                    title={`${panel.label} (${panel.shortcut})`}
                    className={`flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded py-1.5 text-[9.5px] font-medium transition ${
                      activeTab === panel.id
                        ? "bg-amber-400/18 text-amber-200 ring-1 ring-amber-400/45"
                        : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                    }`}
                  >
                    {panel.icon}
                    <span className="truncate">{panel.shortLabel}</span>
                  </button>
                ))}
              </nav>

              {/* Active Inspector Module */}
              <div className="min-h-0 flex-1 overflow-hidden">
                <React.Suspense
                  fallback={<div className="p-4 text-[11px] text-slate-400">Cargando módulo...</div>}
                >
                  {activePanel.render()}
                </React.Suspense>
              </div>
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
      {exportOpen && (
        <React.Suspense fallback={null}>
          <ExportModal
            open={exportOpen}
            onClose={() => setExportOpen(false)}
            onOpenGameSettings={() => setGameSettingsOpen(true)}
          />
        </React.Suspense>
      )}
      {templatesOpen && (
        <React.Suspense fallback={null}>
          <TemplatePickerModal open={templatesOpen} onClose={() => setTemplatesOpen(false)} />
        </React.Suspense>
      )}
      {gameSettingsOpen && (
        <React.Suspense fallback={null}>
          <GameSettingsModal
            open={gameSettingsOpen}
            onClose={() => setGameSettingsOpen(false)}
          />
        </React.Suspense>
      )}
      <EngineTutorialModal
        open={tutorialOpen}
        genre={project.meta.genre}
        initialCompleted={tutorialDone}
        onClose={handleCloseTutorial}
        onActiveAnchorChange={setTutorialAnchor}
      />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenExport={() => setExportOpen(true)}
        onOpenGameSettings={() => setGameSettingsOpen(true)}
        onExportPortableArchive={() => void handleExportPortableArchive()}
        onOpenTemplates={() => setTemplatesOpen(true)}
        onOpenUpdates={onOpenUpdates}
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

export const App: React.FC = () => {
  const activeView = useProjectStore((s) => s.activeView);
  const openProjectInEditor = useProjectStore((s) => s.openProjectInEditor);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [appVersion, setAppVersion] = useState("0.1.0");
  const [availableUpdate, setAvailableUpdate] = useState<AvailableUpdateInfo | null>(null);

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

  return (
    <>
      {activeView === "hub" ? (
        <ProjectHubView
          appVersion={appVersion}
          availableUpdate={availableUpdate}
          onOpenUpdates={() => setUpdatesOpen(true)}
          onOpenProject={openProjectInEditor}
        />
      ) : (
        <EngineProvider>
          <StudioShell
            appVersion={appVersion}
            availableUpdate={availableUpdate}
            onOpenUpdates={() => setUpdatesOpen(true)}
          />
        </EngineProvider>
      )}

      <UpdateModal
        open={updatesOpen}
        onClose={() => setUpdatesOpen(false)}
        initialUpdate={availableUpdate}
        onUpdateDiscovered={(info) => setAvailableUpdate(info)}
      />
    </>
  );
};
