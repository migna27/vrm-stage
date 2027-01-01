import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type {
  CameraPresetName,
  CameraShot,
  ControllerMode,
  DialogueChoice,
  GameVariableValue,
  QuestDefinition,
  ScreenFadeMode,
  SfxPresetId,
  VRMStageProject
} from "@vrmstage/project-schema";
import {
  VRMStageEngine,
  type BattleStateSnapshot,
  type CameraAxisView,
  type DialogueDisplayState,
  type EnvironmentStats,
  type FsmStateChangeEvent,
  type GameNotification,
  type NearbyTriggerInfo,
  type NeuralTelemetryEvent,
  type RenderStats,
  type SaveSlotEntry
} from "@vrmstage/engine-core";
import { useProjectStore } from "../store/useProjectStore";

export interface CinematicPlaybackState {
  active: boolean;
  cinematicId?: string;
  stepIndex: number;
  totalSteps: number;
  elapsedSec: number;
  totalDuration: number;
  stepLabel?: string;
}

export interface EngineContextValue {
  viewportRef: React.RefObject<HTMLDivElement | null>;
  engineRef: React.RefObject<VRMStageEngine | null>;
  dialogueState: DialogueDisplayState;
  screenFade: ScreenFadeMode;
  videoOverlay: { active: boolean; url?: string };
  cinematicBanner: string | null;
  cinematicPlayback: CinematicPlaybackState | null;
  runtimeVars: Record<string, GameVariableValue>;
  runtimeQuests: QuestDefinition[];
  runtimeInventory: Record<string, number>;
  runtimeEquipped: string[];
  battleState: BattleStateSnapshot | null;
  nearbyTrigger: NearbyTriggerInfo | null;
  notifications: GameNotification[];
  fsmStates: Record<string, FsmStateChangeEvent>;
  neuralTelemetry: Record<string, NeuralTelemetryEvent>;
  environmentStats: EnvironmentStats | null;
  renderStats: RenderStats | null;
  audioMuted: boolean;
  showColliderHelpers: boolean;
  showTriggerHelpers: boolean;
  showGrid: boolean;
  saveSlots: SaveSlotEntry[];

  togglePlay: () => void;
  playFromHere: () => void;
  playFromDialogueNode: (dialogueId: string, nodeId: string) => void;
  toggleThirdPerson: () => void;
  applyQuickCamera: (preset: CameraPresetName) => void;
  applyCameraShot: (shot: CameraShot, durationSec?: number) => void;
  snapCameraToView: (view: CameraAxisView) => void;
  focusSelected: () => void;
  toggleAiSimulation: () => void;
  resetGameplayState: () => void;
  captureCameraShot: () => CameraShot | null;
  captureThumbnail: () => string | null;
  playCinematic: (cinematicId: string, startStepIndex?: number) => void;
  recordCinematicToWebM: (cinematicId: string) => Promise<Blob>;
  stopPlayback: () => void;
  setTalking: (speakerId: string | undefined, talking: boolean) => void;
  advanceDialogue: () => void;
  chooseDialogue: (choice: DialogueChoice) => void;
  getDialogueBacklog: () => { speakerName: string; text: string }[];
  triggerEvent: (eventId: string) => boolean;
  interactWithNearbyTrigger: () => boolean;
  useInventoryItem: (itemId: string) => boolean;
  toggleEquipItem: (itemId: string) => boolean;
  startBattle: (encounterId: string) => boolean;
  battleAttack: () => void;
  battleUseSkill: (skillId: string) => void;
  battleDefend: () => void;
  battleUseItem: (itemId: string) => void;
  battleFlee: () => void;
  closeBattle: () => void;
  forceFsmState: (charId: string, stateId: string) => void;
  syncResetCamera: (project: VRMStageProject) => void;
  toggleAudioMute: () => void;
  setShowColliderHelpers: (visible: boolean) => void;
  setShowTriggerHelpers: (visible: boolean) => void;
  setShowGrid: (visible: boolean) => void;
  playSfx: (sfx: SfxPresetId) => void;
  playVoiceBlip: (speakerName?: string) => void;
  refreshSaveSlots: () => void;
  saveToSlot: (slotId: string) => void;
  loadFromSlot: (slotId: string) => void;
  deleteSaveSlot: (slotId: string) => void;
}

const EngineContext = createContext<EngineContextValue | null>(null);

const EMPTY_DIALOGUE: DialogueDisplayState = {
  active: false,
  speakerName: "",
  text: "",
  choices: []
};

export const EngineProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const project = useProjectStore((s) => s.project);
  const selectedCharacterId = useProjectStore((s) => s.selectedCharacterId);
  const selectedAttachmentId = useProjectStore((s) => s.selectedAttachmentId);
  const selectedLightId = useProjectStore((s) => s.selectedLightId);
  const selectedColliderId = useProjectStore((s) => s.selectedColliderId);
  const selectedTriggerId = useProjectStore((s) => s.selectedTriggerId);
  const selectedPropId = useProjectStore((s) => s.selectedPropId);
  const gizmoMode = useProjectStore((s) => s.gizmoMode);
  const gizmoTargetKind = useProjectStore((s) => s.gizmoTargetKind);
  const gizmoSpace = useProjectStore((s) => s.gizmoSpace);
  const gizmoSnapEnabled = useProjectStore((s) => s.gizmoSnapEnabled);
  const gizmoTranslateSnap = useProjectStore((s) => s.gizmoTranslateSnap);
  const gizmoRotateSnapDeg = useProjectStore((s) => s.gizmoRotateSnapDeg);
  const gizmoScaleSnap = useProjectStore((s) => s.gizmoScaleSnap);
  const gizmoSize = useProjectStore((s) => s.gizmoSize);
  const cameraFov = useProjectStore((s) => s.cameraFov);
  const cameraSpeed = useProjectStore((s) => s.cameraSpeed);
  const isPlaying = useProjectStore((s) => s.isPlaying);
  const aiSimulationActive = useProjectStore((s) => s.aiSimulationActive);
  const setPlaying = useProjectStore((s) => s.setPlaying);
  const setAiSimulationActive = useProjectStore((s) => s.setAiSimulationActive);
  const setFps = useProjectStore((s) => s.setFps);
  const setStatusMessage = useProjectStore((s) => s.setStatusMessage);
  const pushConsoleLog = useProjectStore((s) => s.pushConsoleLog);
  const setCharacterControllerMode = useProjectStore((s) => s.setCharacterControllerMode);
  const setActiveScene = useProjectStore((s) => s.setActiveScene);
  const setActiveTab = useProjectStore((s) => s.setActiveTab);
  const setSelectedCharacterId = useProjectStore((s) => s.setSelectedCharacterId);
  const setSelectedLightId = useProjectStore((s) => s.setSelectedLightId);
  const setSelectedColliderId = useProjectStore((s) => s.setSelectedColliderId);
  const setSelectedTriggerId = useProjectStore((s) => s.setSelectedTriggerId);
  const setSelectedPropId = useProjectStore((s) => s.setSelectedPropId);
  const setGizmoTargetKind = useProjectStore((s) => s.setGizmoTargetKind);
  const updateCharacter = useProjectStore((s) => s.updateCharacter);
  const updateAttachment = useProjectStore((s) => s.updateAttachment);
  const updateDynamicLight = useProjectStore((s) => s.updateDynamicLight);
  const updateCollider = useProjectStore((s) => s.updateCollider);
  const updateSceneTrigger = useProjectStore((s) => s.updateSceneTrigger);
  const updateSceneProp = useProjectStore((s) => s.updateSceneProp);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VRMStageEngine | null>(null);

  const [dialogueState, setDialogueState] = useState<DialogueDisplayState>(EMPTY_DIALOGUE);
  const [screenFade, setScreenFade] = useState<ScreenFadeMode>("none");
  const [videoOverlay, setVideoOverlay] = useState<{ active: boolean; url?: string }>({
    active: false
  });
  const [cinematicBanner, setCinematicBanner] = useState<string | null>(null);
  const [cinematicPlayback, setCinematicPlayback] = useState<CinematicPlaybackState | null>(null);
  const [runtimeVars, setRuntimeVars] = useState<Record<string, GameVariableValue>>({});
  const [runtimeQuests, setRuntimeQuests] = useState<QuestDefinition[]>([]);
  const [runtimeInventory, setRuntimeInventory] = useState<Record<string, number>>({});
  const [runtimeEquipped, setRuntimeEquipped] = useState<string[]>([]);
  const [battleState, setBattleState] = useState<BattleStateSnapshot | null>(null);
  const [nearbyTrigger, setNearbyTrigger] = useState<NearbyTriggerInfo | null>(null);
  const [notifications, setNotifications] = useState<GameNotification[]>([]);
  const [audioMuted, setAudioMuted] = useState(false);
  const [showColliderHelpers, setShowColliderHelpersState] = useState(true);
  const [showTriggerHelpers, setShowTriggerHelpersState] = useState(true);
  const [showGrid, setShowGridState] = useState(false);
  const [saveSlots, setSaveSlots] = useState<SaveSlotEntry[]>([]);
  const [fsmStates, setFsmStates] = useState<Record<string, FsmStateChangeEvent>>({});
  const [neuralTelemetry, setNeuralTelemetry] = useState<Record<string, NeuralTelemetryEvent>>({});
  const [environmentStats, setEnvironmentStats] = useState<EnvironmentStats | null>(null);
  const [renderStats, setRenderStats] = useState<RenderStats | null>(null);

  // Boot GPU Engine once
  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    const engine = new VRMStageEngine(container);
    engineRef.current = engine;

    const unsubs = [
      engine.events.on("fps", (value) => setFps(value)),
      engine.events.on("renderStats", (stats) => setRenderStats(stats)),
      engine.events.on("dialogueState", (state) => setDialogueState(state)),
      engine.events.on("screenFade", (fade) => setScreenFade(fade)),
      engine.events.on("videoOverlay", (v) => setVideoOverlay(v)),
      engine.events.on("cinematicProgress", (p) => {
        setCinematicBanner(
          p.active ? `Cinemática (${p.stepIndex + 1}/${p.totalSteps}): ${p.stepLabel ?? ""}` : null
        );
        setCinematicPlayback((prev) =>
          p.active
            ? {
                active: true,
                cinematicId: p.cinematicId ?? prev?.cinematicId,
                stepIndex: p.stepIndex,
                totalSteps: p.totalSteps,
                elapsedSec: p.elapsedSec ?? prev?.elapsedSec ?? 0,
                totalDuration: p.totalDuration ?? prev?.totalDuration ?? 0,
                stepLabel: p.stepLabel
              }
            : null
        );
      }),
      engine.events.on("controllerModeChanged", ({ characterId, mode }) => {
        setCharacterControllerMode(characterId, mode);
      }),
      engine.events.on("variablesChanged", (vars) => setRuntimeVars(vars)),
      engine.events.on("questsChanged", (quests) => setRuntimeQuests(quests)),
      engine.events.on("inventoryChanged", (inv) => setRuntimeInventory(inv)),
      engine.events.on("equippedItemsChanged", (eq) => setRuntimeEquipped(eq)),
      engine.events.on("battleState", (bs) => setBattleState(bs)),
      engine.events.on("nearbyTriggerChanged", (nearby) => setNearbyTrigger(nearby)),
      engine.events.on("gameNotification", (notif) => {
        setNotifications((prev) => [...prev.slice(-3), notif]);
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
      engine.events.on("activeSceneChanged", ({ sceneId }) => {
        if (useProjectStore.getState().project.activeSceneId !== sceneId) {
          setActiveScene(sceneId, false);
        }
      }),
      engine.events.on("transformCommitted", (commit) => {
        if (commit.target.kind === "character") {
          const avgScale = Number(
            ((commit.scale[0] + commit.scale[1] + commit.scale[2]) / 3).toFixed(3)
          );
          updateCharacter(commit.target.characterId, (c) => ({
            ...c,
            position: commit.position,
            rotationYDeg: Math.round(commit.rotationDeg[1]),
            scale: Math.max(0.1, avgScale)
          }));
        } else if (commit.target.kind === "attachment") {
          updateAttachment(commit.target.characterId, commit.target.attachmentId, (att) => ({
            ...att,
            position: commit.position,
            rotationDeg: commit.rotationDeg,
            scale: commit.scale
          }));
        } else if (commit.target.kind === "light") {
          updateDynamicLight(commit.target.lightId, (l) => ({
            ...l,
            position: commit.position
          }));
        } else if (commit.target.kind === "collider") {
          updateCollider(commit.target.colliderId, (col) => ({
            ...col,
            position: commit.position,
            size:
              col.shape === "sphere"
                ? [
                    Math.max(0.4, commit.scale[0]),
                    Math.max(0.4, commit.scale[0]),
                    Math.max(0.4, commit.scale[0])
                  ]
                : [
                    Math.max(0.1, commit.scale[0]),
                    Math.max(0.1, commit.scale[1]),
                    Math.max(0.1, commit.scale[2])
                  ]
          }));
        } else if (commit.target.kind === "trigger") {
          const targetId = commit.target.triggerId;
          updateSceneTrigger(targetId, (tr) => {
            const dx = Math.abs(commit.scale[0] - tr.radius);
            const dz = Math.abs(commit.scale[2] - tr.radius);
            const nextRadius = dx >= dz ? commit.scale[0] : commit.scale[2];
            return {
              ...tr,
              position: commit.position,
              radius: Number(Math.max(0.3, nextRadius).toFixed(2))
            };
          });
        } else if (commit.target.kind === "prop") {
          updateSceneProp(commit.target.propId, (p) => ({
            ...p,
            position: commit.position,
            rotationDeg: commit.rotationDeg,
            scale: [
              Math.max(0.05, commit.scale[0]),
              Math.max(0.05, commit.scale[1]),
              Math.max(0.05, commit.scale[2])
            ]
          }));
        }
      }),
      engine.events.on("objectPicked", (target) => {
        if (!target) return;
        if (target.kind === "character") {
          setSelectedCharacterId(target.characterId);
          setGizmoTargetKind("character");
          setActiveTab("character");
        } else if (target.kind === "light") {
          setSelectedLightId(target.lightId);
          setGizmoTargetKind("light");
          setActiveTab("lighting");
        } else if (target.kind === "collider") {
          setSelectedColliderId(target.colliderId);
          setGizmoTargetKind("collider");
          setActiveTab("lighting");
        } else if (target.kind === "trigger") {
          setSelectedTriggerId(target.triggerId);
          setGizmoTargetKind("trigger");
          setActiveTab("gameplay");
        } else if (target.kind === "prop") {
          setSelectedPropId(target.propId);
          setGizmoTargetKind("prop");
          setActiveTab("lighting");
        }
      }),
      engine.events.on("error", ({ scope, message }) => {
        pushConsoleLog("error", scope, message);
        setStatusMessage(`[${scope}] ${message}`);
      })
    ];

    engine.syncProject(useProjectStore.getState().project, true);
    setSaveSlots(engine.saves.listSlots());

    return () => {
      unsubs.forEach((u) => u());
      engine.dispose();
      engineRef.current = null;
    };
  }, [
    pushConsoleLog,
    setActiveScene,
    setActiveTab,
    setCharacterControllerMode,
    setFps,
    setGizmoTargetKind,
    setSelectedCharacterId,
    setSelectedColliderId,
    setSelectedLightId,
    setSelectedPropId,
    setSelectedTriggerId,
    setStatusMessage,
    updateAttachment,
    updateCharacter,
    updateCollider,
    updateDynamicLight,
    updateSceneProp,
    updateSceneTrigger
  ]);

  // Synchronize Engine whenever project changes
  useEffect(() => {
    engineRef.current?.syncProject(project, false);
  }, [project]);

  useEffect(() => {
    engineRef.current?.setShowColliderHelpers(!isPlaying && showColliderHelpers);
  }, [isPlaying, showColliderHelpers, project.activeSceneId, project.scenes]);

  useEffect(() => {
    engineRef.current?.setShowTriggerHelpers(!isPlaying && showTriggerHelpers);
  }, [isPlaying, showTriggerHelpers, project.activeSceneId, project.scenes]);

  useEffect(() => {
    engineRef.current?.setShowLightHelpers(!isPlaying);
    engineRef.current?.setPickingEnabled(!isPlaying);
  }, [isPlaying]);

  useEffect(() => {
    engineRef.current?.setShowGrid(!isPlaying && showGrid);
  }, [isPlaying, showGrid]);

  // Synchronize Gizmo precision settings
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setGizmoSpace(gizmoSpace);
    engine.setGizmoSnap({
      enabled: gizmoSnapEnabled,
      translation: gizmoTranslateSnap,
      rotationDeg: gizmoRotateSnapDeg,
      scale: gizmoScaleSnap
    });
    engine.setGizmoSize(gizmoSize);
  }, [gizmoRotateSnapDeg, gizmoScaleSnap, gizmoSize, gizmoSnapEnabled, gizmoSpace, gizmoTranslateSnap]);

  // Synchronize Camera FOV and navigation speed
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setCameraFov(cameraFov);
  }, [cameraFov]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setCameraSpeed(cameraSpeed);
  }, [cameraSpeed]);

  // Synchronize 3D Transform Gizmo mode and target
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const activeScene =
      project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
    const activeChar =
      activeScene?.characters.find((c) => c.id === selectedCharacterId) ??
      activeScene?.characters[0];

    if (gizmoMode === "off" || isPlaying) {
      engine.clearGizmo();
      return;
    }

    if (gizmoTargetKind === "light" && selectedLightId) {
      engine.setGizmoMode("translate");
      engine.setGizmoTarget({ kind: "light", lightId: selectedLightId });
      return;
    }

    if (gizmoTargetKind === "collider" && selectedColliderId) {
      engine.setGizmoMode(gizmoMode === "rotate" ? "translate" : gizmoMode);
      engine.setGizmoTarget({ kind: "collider", colliderId: selectedColliderId });
      return;
    }

    if (gizmoTargetKind === "trigger" && selectedTriggerId) {
      engine.setGizmoMode(gizmoMode === "rotate" ? "translate" : gizmoMode);
      engine.setGizmoTarget({ kind: "trigger", triggerId: selectedTriggerId });
      return;
    }

    if (gizmoTargetKind === "prop" && selectedPropId) {
      engine.setGizmoMode(gizmoMode);
      engine.setGizmoTarget({ kind: "prop", propId: selectedPropId });
      return;
    }

    if (!activeChar || activeChar.controllerMode === "third_person") {
      engine.clearGizmo();
      return;
    }

    engine.setGizmoMode(gizmoMode);
    if (gizmoTargetKind === "attachment" && selectedAttachmentId) {
      engine.setGizmoTarget({
        kind: "attachment",
        characterId: activeChar.id,
        attachmentId: selectedAttachmentId
      });
    } else {
      engine.setGizmoTarget({
        kind: "character",
        characterId: activeChar.id
      });
    }
  }, [
    gizmoMode,
    gizmoTargetKind,
    isPlaying,
    project.activeSceneId,
    project.scenes,
    selectedAttachmentId,
    selectedCharacterId,
    selectedColliderId,
    selectedLightId,
    selectedPropId,
    selectedTriggerId
  ]);

  const getActiveCharacter = useCallback(() => {
    const state = useProjectStore.getState();
    const scene =
      state.project.scenes.find((s) => s.id === state.project.activeSceneId) ??
      state.project.scenes[0];
    return (
      scene?.characters.find((c) => c.id === state.selectedCharacterId) ?? scene?.characters[0]
    );
  }, []);

  const togglePlay = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const state = useProjectStore.getState();
    const activeScene =
      state.project.scenes.find((s) => s.id === state.project.activeSceneId) ??
      state.project.scenes[0];
    const activeChar = getActiveCharacter();
    if (isPlaying) {
      engine.stopPlayback();
      if (state.project.meta.genre !== "rpg_3d" && activeChar) {
        engine.setControllerMode("vn_stage", activeChar.id);
      }
      setPlaying(false);
    } else {
      setPlaying(true);
      const thirdPersonChar = activeScene?.characters.find(
        (c) => c.controllerMode === "third_person"
      );
      engine.resetGameplayState();
      if (thirdPersonChar) {
        engine.setControllerMode("third_person", thirdPersonChar.id);
        engine.setAiSimulationActive(true);
        setAiSimulationActive(true);
        setStatusMessage("Modo Juego RPG 3D activo (WASD + Shift + Espacio · E para interactuar)");
      } else {
        if (activeChar) {
          engine.setControllerMode("vn_stage", activeChar.id);
        }
        engine.startDialogue();
      }
    }
  }, [getActiveCharacter, isPlaying, setAiSimulationActive, setPlaying, setStatusMessage]);

  const playFromHere = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const state = useProjectStore.getState();
    const activeScene =
      state.project.scenes.find((s) => s.id === state.project.activeSceneId) ??
      state.project.scenes[0];
    const activeChar = getActiveCharacter();
    setPlaying(true);
    const thirdPersonChar = activeScene?.characters.find(
      (c) => c.controllerMode === "third_person"
    );
    if (thirdPersonChar) {
      engine.setControllerMode("third_person", thirdPersonChar.id);
      engine.setAiSimulationActive(true);
      setAiSimulationActive(true);
    } else {
      if (activeChar) {
        engine.setControllerMode("vn_stage", activeChar.id);
      }
      engine.startDialogue();
    }
    setStatusMessage("Jugando desde escena actual...");
  }, [getActiveCharacter, setAiSimulationActive, setPlaying, setStatusMessage]);

  const playFromDialogueNode = useCallback(
    (dialogueId: string, nodeId: string) => {
      const engine = engineRef.current;
      if (!engine) return;
      setPlaying(true);
      engine.startDialogue(dialogueId, nodeId);
      setStatusMessage(`Jugando diálogo desde nodo '${nodeId}'.`);
    },
    [setPlaying, setStatusMessage]
  );

  const toggleThirdPerson = useCallback(() => {
    const engine = engineRef.current;
    const activeChar = getActiveCharacter();
    if (!engine || !activeChar) return;
    const nextMode: ControllerMode =
      activeChar.controllerMode === "third_person" ? "vn_stage" : "third_person";
    engine.stopPlayback();
    setPlaying(false);
    engine.setControllerMode(nextMode, activeChar.id);
    setStatusMessage(
      nextMode === "third_person"
        ? "Modo Exploración 3ª Persona activo (WASD + Shift + Espacio · E para interactuar)"
        : "Modo Escenario VN restaurado."
    );
  }, [getActiveCharacter, setPlaying, setStatusMessage]);

  const applyQuickCamera = useCallback(
    (preset: CameraPresetName) => {
      const targetId = selectedCharacterId || getActiveCharacter()?.id;
      engineRef.current?.applyCameraShot({
        preset,
        targetCharacterId: targetId
      });
    },
    [getActiveCharacter, selectedCharacterId]
  );

  const applyCameraShot = useCallback((shot: CameraShot, durationSec = 0.55) => {
    engineRef.current?.applyCameraShot(shot, durationSec);
  }, []);

  const snapCameraToView = useCallback((view: CameraAxisView) => {
    engineRef.current?.snapCameraToView(view);
  }, []);

  const toggleAiSimulation = useCallback(() => {
    const next = !aiSimulationActive;
    setAiSimulationActive(next);
    engineRef.current?.setAiSimulationActive(next);
    setStatusMessage(
      next ? "Simulación de FSM / IA activada en vivo." : "Simulación de IA pausada."
    );
  }, [aiSimulationActive, setAiSimulationActive, setStatusMessage]);

  const resetGameplayState = useCallback(() => {
    engineRef.current?.resetGameplayState();
    setStatusMessage("Escena, variables, misiones y estados FSM reiniciados.");
  }, [setStatusMessage]);

  const captureCameraShot = useCallback((): CameraShot | null => {
    return engineRef.current?.captureCameraShot() ?? null;
  }, []);

  const playCinematic = useCallback((cinematicId: string, startStepIndex = 0) => {
    engineRef.current?.playCinematic(cinematicId, undefined, startStepIndex);
  }, []);

  const recordCinematicToWebM = useCallback(async (cinematicId: string): Promise<Blob> => {
    const engine = engineRef.current;
    if (!engine) {
      throw new Error("El motor 3D aún no está inicializado.");
    }
    return engine.recordCinematicToWebM(cinematicId);
  }, []);

  const stopPlayback = useCallback(() => {
    engineRef.current?.stopPlayback();
  }, []);

  const setTalking = useCallback((speakerId: string | undefined, talking: boolean) => {
    engineRef.current?.setTalking(speakerId, talking);
  }, []);

  const advanceDialogue = useCallback(() => {
    engineRef.current?.advanceDialogue();
  }, []);

  const chooseDialogue = useCallback((choice: DialogueChoice) => {
    engineRef.current?.chooseDialogue(choice);
  }, []);

  const getDialogueBacklog = useCallback(() => {
    return engineRef.current?.dialogueRunner.getBacklog() ?? [];
  }, []);

  const triggerEvent = useCallback((eventId: string) => {
    return engineRef.current?.triggerEvent(eventId) ?? false;
  }, []);

  const interactWithNearbyTrigger = useCallback(() => {
    return engineRef.current?.interactWithNearbyTrigger() ?? false;
  }, []);

  const useInventoryItem = useCallback((itemId: string) => {
    return engineRef.current?.useInventoryItem(itemId) ?? false;
  }, []);

  const toggleEquipItem = useCallback((itemId: string) => {
    return engineRef.current?.toggleEquipItem(itemId) ?? false;
  }, []);

  const startBattle = useCallback((encounterId: string) => {
    return engineRef.current?.startBattle(encounterId) ?? false;
  }, []);

  const battleAttack = useCallback(() => {
    engineRef.current?.battleAttack();
  }, []);

  const battleUseSkill = useCallback((skillId: string) => {
    engineRef.current?.battleUseSkill(skillId);
  }, []);

  const battleDefend = useCallback(() => {
    engineRef.current?.battleDefend();
  }, []);

  const battleUseItem = useCallback((itemId: string) => {
    engineRef.current?.battleUseItem(itemId);
  }, []);

  const battleFlee = useCallback(() => {
    engineRef.current?.battleFlee();
  }, []);

  const closeBattle = useCallback(() => {
    engineRef.current?.closeBattle();
  }, []);

  const forceFsmState = useCallback((charId: string, stateId: string) => {
    engineRef.current?.aiManager.forceState(charId, stateId);
  }, []);

  const syncResetCamera = useCallback((nextProject: VRMStageProject) => {
    engineRef.current?.syncProject(nextProject, true);
  }, []);

  const toggleAudioMute = useCallback(() => {
    setAudioMuted((prev) => {
      const next = !prev;
      engineRef.current?.setAudioMuted(next);
      return next;
    });
  }, []);

  const playSfx = useCallback((sfx: SfxPresetId) => {
    engineRef.current?.playSfx(sfx);
  }, []);

  const playVoiceBlip = useCallback((speakerName?: string) => {
    engineRef.current?.playVoiceBlip(speakerName);
  }, []);

  const refreshSaveSlots = useCallback(() => {
    setSaveSlots(engineRef.current?.saves.listSlots() ?? []);
  }, []);

  const saveToSlot = useCallback(
    (slotId: string) => {
      const engine = engineRef.current;
      if (!engine) return;
      const saved = engine.captureSaveSnapshot(slotId);
      if (saved) {
        engine.playSfx("confirm");
        setSaveSlots(engine.saves.listSlots());
        setStatusMessage(`Partida guardada en ${slotId}`);
      }
    },
    [setStatusMessage]
  );

  const loadFromSlot = useCallback(
    (slotId: string) => {
      const engine = engineRef.current;
      if (!engine) return;
      const data = engine.saves.load(slotId);
      if (!data) return;
      engine.playSfx("confirm");
      if (data.dialogueId) {
        setPlaying(true);
      }
      engine.restoreSaveSnapshot(data);
      setSaveSlots(engine.saves.listSlots());
      setStatusMessage(`Partida cargada desde ${slotId}`);
    },
    [setPlaying, setStatusMessage]
  );

  const deleteSaveSlot = useCallback(
    (slotId: string) => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.saves.delete(slotId);
      setSaveSlots(engine.saves.listSlots());
    },
    []
  );

  const setShowColliderHelpers = useCallback((visible: boolean) => {
    setShowColliderHelpersState(visible);
  }, []);

  const setShowTriggerHelpers = useCallback((visible: boolean) => {
    setShowTriggerHelpersState(visible);
  }, []);

  const setShowGrid = useCallback((visible: boolean) => {
    setShowGridState(visible);
  }, []);

  const focusSelected = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const state = useProjectStore.getState();
    if (state.gizmoTargetKind === "light" && state.selectedLightId) {
      engine.focusTarget({ kind: "light", lightId: state.selectedLightId });
      return;
    }
    if (state.gizmoTargetKind === "collider" && state.selectedColliderId) {
      engine.focusTarget({ kind: "collider", colliderId: state.selectedColliderId });
      return;
    }
    if (state.gizmoTargetKind === "trigger" && state.selectedTriggerId) {
      engine.focusTarget({ kind: "trigger", triggerId: state.selectedTriggerId });
      return;
    }
    if (state.gizmoTargetKind === "prop" && state.selectedPropId) {
      engine.focusTarget({ kind: "prop", propId: state.selectedPropId });
      return;
    }
    const activeChar = getActiveCharacter();
    if (!activeChar) {
      engine.focusTarget(null);
      return;
    }
    if (state.gizmoTargetKind === "attachment" && state.selectedAttachmentId) {
      engine.focusTarget({
        kind: "attachment",
        characterId: activeChar.id,
        attachmentId: state.selectedAttachmentId
      });
    } else {
      engine.focusTarget({
        kind: "character",
        characterId: activeChar.id
      });
    }
  }, [getActiveCharacter]);

  const captureThumbnail = useCallback((): string | null => {
    return engineRef.current?.captureThumbnailDataUrl(320, 180) ?? null;
  }, []);

  const value = useMemo<EngineContextValue>(
    () => ({
      viewportRef,
      engineRef,
      dialogueState,
      screenFade,
      videoOverlay,
      cinematicBanner,
      cinematicPlayback,
      runtimeVars,
      runtimeQuests,
      runtimeInventory,
      runtimeEquipped,
      battleState,
      nearbyTrigger,
      notifications,
      fsmStates,
      neuralTelemetry,
      environmentStats,
      renderStats,
      audioMuted,
      showColliderHelpers,
      showTriggerHelpers,
      showGrid,
      saveSlots,
      togglePlay,
      playFromHere,
      playFromDialogueNode,
      toggleThirdPerson,
      applyQuickCamera,
      applyCameraShot,
      snapCameraToView,
      focusSelected,
      toggleAiSimulation,
      resetGameplayState,
      captureCameraShot,
      captureThumbnail,
      playCinematic,
      recordCinematicToWebM,
      stopPlayback,
      setTalking,
      advanceDialogue,
      chooseDialogue,
      getDialogueBacklog,
      triggerEvent,
      interactWithNearbyTrigger,
      useInventoryItem,
      toggleEquipItem,
      startBattle,
      battleAttack,
      battleUseSkill,
      battleDefend,
      battleUseItem,
      battleFlee,
      closeBattle,
      forceFsmState,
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
    }),
    [
      dialogueState,
      screenFade,
      videoOverlay,
      cinematicBanner,
      cinematicPlayback,
      runtimeVars,
      runtimeQuests,
      runtimeInventory,
      runtimeEquipped,
      battleState,
      nearbyTrigger,
      notifications,
      fsmStates,
      neuralTelemetry,
      environmentStats,
      renderStats,
      audioMuted,
      showColliderHelpers,
      showTriggerHelpers,
      showGrid,
      saveSlots,
      togglePlay,
      playFromHere,
      playFromDialogueNode,
      toggleThirdPerson,
      applyQuickCamera,
      applyCameraShot,
      snapCameraToView,
      focusSelected,
      toggleAiSimulation,
      resetGameplayState,
      captureCameraShot,
      captureThumbnail,
      playCinematic,
      recordCinematicToWebM,
      stopPlayback,
      setTalking,
      advanceDialogue,
      chooseDialogue,
      getDialogueBacklog,
      triggerEvent,
      interactWithNearbyTrigger,
      useInventoryItem,
      toggleEquipItem,
      startBattle,
      battleAttack,
      battleUseSkill,
      battleDefend,
      battleUseItem,
      battleFlee,
      closeBattle,
      forceFsmState,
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
    ]
  );

  return <EngineContext.Provider value={value}>{children}</EngineContext.Provider>;
};

export function useEngine(): EngineContextValue {
  const ctx = useContext(EngineContext);
  if (!ctx) {
    throw new Error("useEngine() debe usarse dentro de <EngineProvider>.");
  }
  return ctx;
}
