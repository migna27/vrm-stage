import { create } from "zustand";
import {
  createNewProject,
  createSampleProject,
  createTriggerForProp,
  DEFAULT_SCENE_AUDIO,
  DEFAULT_SHADER_OVERRIDE,
  DEFAULT_SPRING_PHYSICS,
  getBuiltinScenePropMeta,
  getDefaultInteractionPresetForProp,
  LIGHTING_PRESETS,
  resolveGameUiConfig,
  type AssetEntry,
  type BattleEncounterDefinition,
  type BoneAttachment,
  type BuiltinScenePropId,
  type CameraBookmark,
  type CameraShot,
  type CharacterInstance,
  type CinematicChain,
  type CinematicStep,
  type ControllerMode,
  type DialogueGraph,
  type GameEventRule,
  type GameUiConfig,
  type GameVariableValue,
  type ItemDefinition,
  type LightingConfig,
  type LightingPresetId,
  type NeuralBehaviorConfig,
  type PhysicsWorldConfig,
  type PostFxConfig,
  type ProjectMeta,
  type PropInteractionPresetId,
  type QuestDefinition,
  type RenderSettings,
  type SceneAudioConfig,
  type SceneCollider,
  type SceneDefinition,
  type SceneDynamicLight,
  type SceneParticlePreset,
  type SceneProp,
  type SceneTrigger,
  type StateMachineDefinition,
  type VRMStageProject
} from "@vrmstage/project-schema";
import { CommandHistoryStack, createSnapshotClone } from "../patterns/CommandHistory";

export type StudioTab = "character" | "assets" | "lighting" | "cinematics" | "dialogue" | "gameplay";
export type EditorGizmoMode = "translate" | "rotate" | "scale" | "off";
export type EditorGizmoTargetKind = "character" | "attachment" | "light" | "collider" | "trigger" | "prop";
export type EditorGizmoSpace = "local" | "world";
export type EditorActiveView = "hub" | "editor";
export type ConsoleLogLevel = "info" | "warn" | "error";

export interface ConsoleLogEntry {
  id: string;
  timestamp: string;
  level: ConsoleLogLevel;
  scope: string;
  message: string;
}

const MAX_CONSOLE_LOGS = 100;
let consoleLogCounter = 1;

function createLogEntry(
  level: ConsoleLogLevel,
  scope: string,
  message: string
): ConsoleLogEntry {
  return {
    id: `log_${consoleLogCounter++}`,
    timestamp: new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    }),
    level,
    scope,
    message
  };
}

const projectHistory = new CommandHistoryStack<VRMStageProject>(50);

function getHistoryMeta() {
  return {
    canUndo: projectHistory.canUndo(),
    canRedo: projectHistory.canRedo(),
    undoLabel: projectHistory.getUndoLabel(),
    redoLabel: projectHistory.getRedoLabel()
  };
}

function commitProjectChange(
  state: EditorStore,
  label: string,
  nextProject: VRMStageProject,
  extraState?: Partial<EditorStore>
): Partial<EditorStore> {
  projectHistory.record(
    label,
    createSnapshotClone(state.project),
    createSnapshotClone(nextProject)
  );
  return {
    project: nextProject,
    ...getHistoryMeta(),
    ...extraState
  };
}

function resolveValidSelection(project: VRMStageProject, preferredCharId: string, preferredAttId: string | null) {
  const scene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  const char =
    scene?.characters.find((c) => c.id === preferredCharId) ?? scene?.characters[0];
  const selectedCharacterId = char?.id ?? "";
  const selectedAttachmentId =
    preferredAttId && char?.attachments.some((a) => a.id === preferredAttId)
      ? preferredAttId
      : char?.attachments[0]?.id ?? null;
  return { selectedCharacterId, selectedAttachmentId };
}

export interface EditorStore {
  activeView: EditorActiveView;
  activeProjectId: string | null;
  isDirty: boolean;
  lastSavedAt: string | null;
  project: VRMStageProject;
  assetBlobs: Map<string, Blob>;
  activeTab: StudioTab;
  selectedCharacterId: string;
  selectedAttachmentId: string | null;
  selectedLightId: string | null;
  selectedColliderId: string | null;
  selectedTriggerId: string | null;
  selectedPropId: string | null;
  selectedDialogueId: string;
  selectedCinematicId: string;
  selectedCinematicStepId: string | null;
  isPlaying: boolean;
  isRecording: boolean;
  aiSimulationActive: boolean;
  fps: number;
  statusMessage: string | null;

  // Command Pattern Undo/Redo & Workspace UI state
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  sidebarCollapsed: boolean;
  gizmoMode: EditorGizmoMode;
  gizmoTargetKind: EditorGizmoTargetKind;
  gizmoSpace: EditorGizmoSpace;
  gizmoSnapEnabled: boolean;
  gizmoTranslateSnap: number;
  gizmoRotateSnapDeg: number;
  gizmoScaleSnap: number;
  gizmoSize: number;
  cameraFov: number;
  cameraSpeed: number;
  consoleLogs: ConsoleLogEntry[];
  lastAutosavedAt: string | null;

  setActiveTab: (tab: StudioTab) => void;
  setSelectedCharacterId: (id: string) => void;
  setSelectedAttachmentId: (id: string | null) => void;
  setSelectedLightId: (id: string | null) => void;
  setSelectedColliderId: (id: string | null) => void;
  setSelectedTriggerId: (id: string | null) => void;
  setSelectedPropId: (id: string | null) => void;
  setSelectedDialogueId: (dialogueId: string) => void;
  setSelectedCinematicId: (id: string) => void;
  setSelectedCinematicStepId: (id: string | null) => void;
  setPlaying: (playing: boolean) => void;
  setRecording: (recording: boolean) => void;
  setAiSimulationActive: (active: boolean) => void;
  setFps: (fps: number) => void;
  setStatusMessage: (msg: string | null) => void;
  setLastAutosavedAt: (iso: string | null) => void;
  markSaved: (savedAt: string) => void;
  openProjectInEditor: (project: VRMStageProject, assetBlobs?: Map<string, Blob>) => void;
  closeProjectToHub: () => void;
  undo: () => void;
  redo: () => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setGizmoMode: (mode: EditorGizmoMode) => void;
  setGizmoTargetKind: (kind: EditorGizmoTargetKind) => void;
  setGizmoSpace: (space: EditorGizmoSpace) => void;
  toggleGizmoSpace: () => void;
  setGizmoSnapEnabled: (enabled: boolean) => void;
  toggleGizmoSnap: () => void;
  setGizmoTranslateSnap: (step: number) => void;
  setGizmoRotateSnapDeg: (deg: number) => void;
  setGizmoScaleSnap: (step: number) => void;
  setGizmoSize: (size: number) => void;
  setCameraFov: (fov: number) => void;
  setCameraSpeed: (speed: number) => void;
  pushConsoleLog: (level: ConsoleLogLevel, scope: string, message: string) => void;
  clearConsoleLogs: () => void;

  loadProject: (project: VRMStageProject, assetBlobs?: Map<string, Blob>) => void;
  updateMetaTitle: (title: string) => void;
  updateProjectMeta: (patch: Partial<ProjectMeta>) => void;
  updateGameUi: (patch: Partial<GameUiConfig>) => void;
  updateRenderSettings: (patch: Partial<RenderSettings>) => void;

  // Asset Library
  addAsset: (entry: AssetEntry, blob?: Blob) => void;
  removeAsset: (assetId: string) => void;

  // Character Studio
  addCharacter: (name?: string, assetId?: string) => void;
  duplicateCharacter: (characterId: string) => void;
  updateCharacter: (characterId: string, updater: (char: CharacterInstance) => CharacterInstance) => void;
  removeCharacter: (characterId: string) => void;
  setCharacterControllerMode: (characterId: string, mode: ControllerMode) => void;

  // Bone Attachments
  addAttachment: (characterId: string, attachment: BoneAttachment) => void;
  duplicateAttachment: (characterId: string, attachmentId: string) => void;
  updateAttachment: (
    characterId: string,
    attachmentId: string,
    updater: (att: BoneAttachment) => BoneAttachment
  ) => void;
  removeAttachment: (characterId: string, attachmentId: string) => void;

  // Scene, Lighting, PostFX & Physics
  setActiveScene: (sceneId: string, recordHistory?: boolean) => void;
  addScene: (name?: string) => void;
  duplicateActiveScene: () => void;
  removeScene: (sceneId: string) => void;
  updateActiveScene: (updater: (scene: SceneDefinition) => SceneDefinition) => void;
  applyLightingPreset: (preset: LightingPresetId) => void;
  updateLighting: (patch: Partial<LightingConfig>) => void;
  updateDynamicLight: (
    lightId: string,
    updater: (light: SceneDynamicLight) => SceneDynamicLight
  ) => void;
  updateCollider: (colliderId: string, updater: (col: SceneCollider) => SceneCollider) => void;
  addSceneTrigger: (partial?: Partial<SceneTrigger>) => void;
  updateSceneTrigger: (
    triggerId: string,
    updater: (trigger: SceneTrigger) => SceneTrigger
  ) => void;
  duplicateSceneTrigger: (triggerId: string) => void;
  removeSceneTrigger: (triggerId: string) => void;
  addSceneProp: (partial?: Partial<SceneProp> & { builtinProp?: BuiltinScenePropId }) => string;
  updateSceneProp: (propId: string, updater: (prop: SceneProp) => SceneProp) => void;
  duplicateSceneProp: (propId: string) => void;
  removeSceneProp: (propId: string) => void;
  linkPropToTrigger: (propId: string, preset?: PropInteractionPresetId) => string | null;
  addCameraBookmark: (name: string, shot: CameraShot) => void;
  updateCameraBookmark: (
    bookmarkId: string,
    updater: (b: CameraBookmark) => CameraBookmark
  ) => void;
  removeCameraBookmark: (bookmarkId: string) => void;
  updatePostFx: (patch: Partial<PostFxConfig>) => void;
  setSceneParticles: (preset: SceneParticlePreset) => void;
  updatePhysics: (patch: Partial<PhysicsWorldConfig>) => void;
  updateSceneAudio: (patch: Partial<SceneAudioConfig>) => void;

  // Cinematics
  addCinematicChain: (name?: string) => string;
  updateCinematic: (cinematicId: string, updater: (chain: CinematicChain) => CinematicChain) => void;
  addCinematicStep: (cinematicId: string, step: CinematicStep) => void;

  // Dialogue
  addDialogueGraph: (name?: string) => string;
  duplicateDialogueGraph: (dialogueId: string) => string | null;
  renameDialogueGraph: (dialogueId: string, name: string) => void;
  removeDialogueGraph: (dialogueId: string) => void;
  setSceneActiveDialogue: (dialogueId: string) => void;
  updateDialogueGraph: (graph: DialogueGraph) => void;

  // Phase 2: Variables, Quests, Events, Items, FSMs & Neural Behaviors
  setProjectVariable: (name: string, value: GameVariableValue) => void;
  removeProjectVariable: (name: string) => void;
  addQuest: (quest: QuestDefinition) => void;
  updateQuest: (questId: string, updater: (q: QuestDefinition) => QuestDefinition) => void;
  removeQuest: (questId: string) => void;
  addEventRule: (rule: GameEventRule) => void;
  updateEventRule: (ruleId: string, updater: (r: GameEventRule) => GameEventRule) => void;
  removeEventRule: (ruleId: string) => void;
  addItem: (item: ItemDefinition) => void;
  updateItem: (itemId: string, updater: (item: ItemDefinition) => ItemDefinition) => void;
  removeItem: (itemId: string) => void;
  setStartingInventoryItem: (itemId: string, quantity: number) => void;
  toggleStartingEquippedItem: (itemId: string) => void;
  addBattleEncounter: (encounter: BattleEncounterDefinition) => void;
  updateBattleEncounter: (
    encounterId: string,
    updater: (enc: BattleEncounterDefinition) => BattleEncounterDefinition
  ) => void;
  removeBattleEncounter: (encounterId: string) => void;
  upsertStateMachine: (fsm: StateMachineDefinition) => void;
  removeStateMachine: (fsmId: string) => void;
  upsertNeuralBehavior: (nn: NeuralBehaviorConfig) => void;
  removeNeuralBehavior: (nnId: string) => void;
}

const initialProject = createNewProject({ title: "Sin título", genre: "blank" });

function updateSceneHelper(
  project: VRMStageProject,
  updater: (scene: SceneDefinition) => SceneDefinition
): VRMStageProject {
  return {
    ...project,
    scenes: project.scenes.map((s) => (s.id === project.activeSceneId ? updater(s) : s))
  };
}

export const useProjectStore = create<EditorStore>((set) => ({
  activeView: "hub",
  activeProjectId: null,
  isDirty: false,
  lastSavedAt: null,
  project: initialProject,
  assetBlobs: new Map(),
  activeTab: "character",
  selectedCharacterId: "",
  selectedAttachmentId: null,
  selectedLightId: null,
  selectedColliderId: null,
  selectedTriggerId: null,
  selectedPropId: null,
  selectedDialogueId:
    initialProject.scenes[0]?.activeDialogueId ?? initialProject.dialogues[0]?.id ?? "",
  selectedCinematicId: initialProject.cinematics[0]?.id ?? "",
  selectedCinematicStepId: null,
  isPlaying: false,
  isRecording: false,
  aiSimulationActive: false,
  fps: 60,
  statusMessage: null,

  canUndo: false,
  canRedo: false,
  undoLabel: null,
  redoLabel: null,
  sidebarCollapsed: false,
  gizmoMode: "translate",
  gizmoTargetKind: "character",
  gizmoSpace: "local",
  gizmoSnapEnabled: false,
  gizmoTranslateSnap: 0.25,
  gizmoRotateSnapDeg: 15,
  gizmoScaleSnap: 0.1,
  gizmoSize: 0.75,
  cameraFov: 38,
  cameraSpeed: 1,
  consoleLogs: [
    createLogEntry(
      "info",
      "Motor",
      "Motor VRMStage inicializado. Pulsa F1 dentro de un proyecto para ver el tutorial."
    )
  ],
  lastAutosavedAt: null,

  setActiveTab: (activeTab) => set({ activeTab }),
  setSelectedCharacterId: (selectedCharacterId) =>
    set((state) => {
      const scene = state.project.scenes.find((s) => s.id === state.project.activeSceneId);
      const char = scene?.characters.find((c) => c.id === selectedCharacterId);
      return {
        selectedCharacterId,
        selectedAttachmentId: char?.attachments[0]?.id ?? null
      };
    }),
  setSelectedAttachmentId: (selectedAttachmentId) => set({ selectedAttachmentId }),
  setSelectedLightId: (selectedLightId) => set({ selectedLightId }),
  setSelectedColliderId: (selectedColliderId) => set({ selectedColliderId }),
  setSelectedTriggerId: (selectedTriggerId) => set({ selectedTriggerId }),
  setSelectedPropId: (selectedPropId) => set({ selectedPropId }),
  setSelectedDialogueId: (selectedDialogueId) => set({ selectedDialogueId }),
  setSelectedCinematicId: (selectedCinematicId) =>
    set({ selectedCinematicId, selectedCinematicStepId: null }),
  setSelectedCinematicStepId: (selectedCinematicStepId) => set({ selectedCinematicStepId }),
  setPlaying: (isPlaying) => set({ isPlaying }),
  setRecording: (isRecording) => set({ isRecording }),
  setAiSimulationActive: (aiSimulationActive) => set({ aiSimulationActive }),
  setFps: (fps) => set({ fps }),
  setStatusMessage: (statusMessage) =>
    set((state) => {
      if (!statusMessage) return { statusMessage };
      const nextLogs = [
        ...state.consoleLogs.slice(-(MAX_CONSOLE_LOGS - 1)),
        createLogEntry("info", "Editor", statusMessage)
      ];
      return { statusMessage, consoleLogs: nextLogs };
    }),
  setLastAutosavedAt: (lastAutosavedAt) => set({ lastAutosavedAt }),
  markSaved: (savedAt) =>
    set({
      isDirty: false,
      lastSavedAt: savedAt,
      lastAutosavedAt: savedAt
    }),
  openProjectInEditor: (project, assetBlobs) => {
    projectHistory.clear();
    const scene =
      project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
    const firstChar = scene?.characters[0];
    set({
      activeView: "editor",
      activeProjectId: project.meta.id ?? null,
      isDirty: false,
      lastSavedAt: project.meta.updatedAt ?? null,
      lastAutosavedAt: project.meta.updatedAt ?? null,
      project,
      assetBlobs: assetBlobs ? new Map(assetBlobs) : new Map(),
      activeTab: firstChar ? "character" : "lighting",
      selectedCharacterId: firstChar?.id ?? "",
      selectedAttachmentId: firstChar?.attachments[0]?.id ?? null,
      selectedLightId: scene?.lighting.dynamicLights[0]?.id ?? null,
      selectedColliderId: scene?.physics.colliders[0]?.id ?? null,
      selectedTriggerId: scene?.triggers?.[0]?.id ?? null,
      selectedPropId: scene?.props?.[0]?.id ?? null,
      selectedDialogueId: scene?.activeDialogueId ?? project.dialogues[0]?.id ?? "",
      selectedCinematicId: project.cinematics[0]?.id ?? "",
      selectedCinematicStepId: null,
      gizmoTargetKind: "character",
      isPlaying: false,
      aiSimulationActive: false,
      ...getHistoryMeta()
    });
  },
  closeProjectToHub: () => {
    projectHistory.clear();
    set({
      activeView: "hub",
      activeProjectId: null,
      selectedTriggerId: null,
      selectedPropId: null,
      selectedCinematicStepId: null,
      isPlaying: false,
      isRecording: false,
      aiSimulationActive: false,
      isDirty: false,
      statusMessage: null,
      ...getHistoryMeta()
    });
  },

  undo: () =>
    set((state) => {
      const res = projectHistory.undo();
      if (!res) return state;
      const sel = resolveValidSelection(
        res.snapshot,
        state.selectedCharacterId,
        state.selectedAttachmentId
      );
      const activeSc =
        res.snapshot.scenes.find((s) => s.id === res.snapshot.activeSceneId) ??
        res.snapshot.scenes[0];
      const validDlg = res.snapshot.dialogues.some((d) => d.id === state.selectedDialogueId)
        ? state.selectedDialogueId
        : activeSc?.activeDialogueId ?? res.snapshot.dialogues[0]?.id ?? "";
      return {
        project: res.snapshot,
        ...sel,
        selectedDialogueId: validDlg,
        ...getHistoryMeta(),
        statusMessage: `Deshacer: ${res.label}`
      };
    }),

  redo: () =>
    set((state) => {
      const res = projectHistory.redo();
      if (!res) return state;
      const sel = resolveValidSelection(
        res.snapshot,
        state.selectedCharacterId,
        state.selectedAttachmentId
      );
      const activeSc =
        res.snapshot.scenes.find((s) => s.id === res.snapshot.activeSceneId) ??
        res.snapshot.scenes[0];
      const validDlg = res.snapshot.dialogues.some((d) => d.id === state.selectedDialogueId)
        ? state.selectedDialogueId
        : activeSc?.activeDialogueId ?? res.snapshot.dialogues[0]?.id ?? "";
      return {
        project: res.snapshot,
        ...sel,
        selectedDialogueId: validDlg,
        ...getHistoryMeta(),
        statusMessage: `Rehacer: ${res.label}`
      };
    }),

  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  setGizmoMode: (gizmoMode) => set({ gizmoMode }),
  setGizmoTargetKind: (gizmoTargetKind) => set({ gizmoTargetKind }),
  setGizmoSpace: (gizmoSpace) => set({ gizmoSpace }),
  toggleGizmoSpace: () =>
    set((state) => ({ gizmoSpace: state.gizmoSpace === "local" ? "world" : "local" })),
  setGizmoSnapEnabled: (gizmoSnapEnabled) => set({ gizmoSnapEnabled }),
  toggleGizmoSnap: () => set((state) => ({ gizmoSnapEnabled: !state.gizmoSnapEnabled })),
  setGizmoTranslateSnap: (step) =>
    set({ gizmoTranslateSnap: Math.max(0.01, Math.min(5, step)) }),
  setGizmoRotateSnapDeg: (deg) =>
    set({ gizmoRotateSnapDeg: Math.max(1, Math.min(90, deg)) }),
  setGizmoScaleSnap: (step) =>
    set({ gizmoScaleSnap: Math.max(0.01, Math.min(1, step)) }),
  setGizmoSize: (size) => set({ gizmoSize: Math.max(0.35, Math.min(1.5, size)) }),
  setCameraFov: (fov) => set({ cameraFov: Math.max(20, Math.min(90, fov)) }),
  setCameraSpeed: (speed) => set({ cameraSpeed: Math.max(0.25, Math.min(3, speed)) }),
  pushConsoleLog: (level, scope, message) =>
    set((state) => ({
      consoleLogs: [
        ...state.consoleLogs.slice(-(MAX_CONSOLE_LOGS - 1)),
        createLogEntry(level, scope, message)
      ]
    })),
  clearConsoleLogs: () => set({ consoleLogs: [] }),

  loadProject: (project, assetBlobs) =>
    set((state) => {
      projectHistory.clear();
      const resolvedId = project.meta.id ?? state.activeProjectId ?? undefined;
      const nextProject: VRMStageProject =
        resolvedId && project.meta.id !== resolvedId
          ? { ...project, meta: { ...project.meta, id: resolvedId } }
          : project;
      const scene =
        nextProject.scenes.find((s) => s.id === nextProject.activeSceneId) ??
        nextProject.scenes[0];
      return {
        project: nextProject,
        ...(assetBlobs ? { assetBlobs: new Map(assetBlobs) } : {}),
        activeProjectId: resolvedId ?? state.activeProjectId,
        selectedCharacterId: scene?.characters[0]?.id ?? "",
        selectedAttachmentId: scene?.characters[0]?.attachments[0]?.id ?? null,
        selectedLightId: scene?.lighting.dynamicLights[0]?.id ?? null,
        selectedColliderId: scene?.physics.colliders[0]?.id ?? null,
        selectedTriggerId: scene?.triggers?.[0]?.id ?? null,
        selectedPropId: scene?.props?.[0]?.id ?? null,
        selectedDialogueId: scene?.activeDialogueId ?? nextProject.dialogues[0]?.id ?? "",
        selectedCinematicId: nextProject.cinematics[0]?.id ?? "",
        selectedCinematicStepId: null,
        gizmoTargetKind: "character",
        isPlaying: false,
        ...getHistoryMeta()
      };
    }),

  updateMetaTitle: (title) =>
    set((state) =>
      commitProjectChange(state, "Renombrar proyecto", {
        ...state.project,
        meta: { ...state.project.meta, title }
      })
    ),

  updateProjectMeta: (patch) =>
    set((state) =>
      commitProjectChange(state, "Editar metadatos del juego", {
        ...state.project,
        meta: { ...state.project.meta, ...patch }
      })
    ),

  updateGameUi: (patch) =>
    set((state) => {
      const current = resolveGameUiConfig(state.project.gameUi, state.project.meta.genre);
      return commitProjectChange(state, "Ajustar tema y portada del juego", {
        ...state.project,
        gameUi: { ...current, ...patch }
      });
    }),

  updateRenderSettings: (patch) =>
    set((state) =>
      commitProjectChange(state, "Ajustar render GPU", {
        ...state.project,
        renderSettings: { ...state.project.renderSettings, ...patch }
      })
    ),

  addAsset: (entry, blob) =>
    set((state) => {
      const nextBlobs = new Map(state.assetBlobs);
      if (blob) nextBlobs.set(entry.id, blob);
      const exists = state.project.assets.some((a) => a.id === entry.id);
      const nextAssets = exists
        ? state.project.assets.map((a) => (a.id === entry.id ? entry : a))
        : [entry, ...state.project.assets];
      return commitProjectChange(
        state,
        exists ? "Actualizar recurso" : "Añadir recurso",
        {
          ...state.project,
          assets: nextAssets
        },
        { assetBlobs: nextBlobs }
      );
    }),

  removeAsset: (assetId) =>
    set((state) => {
      const nextBlobs = new Map(state.assetBlobs);
      nextBlobs.delete(assetId);
      return commitProjectChange(
        state,
        "Eliminar recurso",
        {
          ...state.project,
          assets: state.project.assets.filter((a) => a.id !== assetId)
        },
        { assetBlobs: nextBlobs }
      );
    }),

  addCharacter: (name, assetId) =>
    set((state) => {
      const scene = state.project.scenes.find((s) => s.id === state.project.activeSceneId);
      const count = (scene?.characters.length ?? 0) + 1;
      const newId = `char_${Date.now().toString(36)}`;
      const newChar: CharacterInstance = {
        id: newId,
        name: name ?? `Personaje ${count}`,
        assetId: assetId ?? "builtin:demo-humanoid",
        position: [(count - 1) * 1.15 * (count % 2 === 0 ? 1 : -1), 0, 0],
        rotationYDeg: 0,
        scale: 1,
        expression: "neutral",
        expressionWeights: {},
        customExpressions: [],
        animation: "idle",
        controllerMode: "vn_stage",
        shaderOverride: { ...DEFAULT_SHADER_OVERRIDE },
        attachments: [],
        springBoneWindScale: 1,
        lookAtCamera: true
      };
      const nextProject = updateSceneHelper(state.project, (s) => ({
        ...s,
        characters: [...s.characters, newChar]
      }));
      return commitProjectChange(state, "Añadir personaje", nextProject, {
        selectedCharacterId: newId,
        selectedAttachmentId: null
      });
    }),

  duplicateCharacter: (characterId) =>
    set((state) => {
      const scene = state.project.scenes.find((s) => s.id === state.project.activeSceneId);
      const source = scene?.characters.find((c) => c.id === characterId);
      if (!source) return state;
      const newId = `char_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const cloned = createSnapshotClone(source);
      cloned.id = newId;
      cloned.name = `${source.name} (Copia)`;
      cloned.position = [
        Number((source.position[0] + 0.65).toFixed(3)),
        source.position[1],
        source.position[2]
      ];
      cloned.attachments = cloned.attachments.map((att, idx) => ({
        ...att,
        id: `att_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 4)}`
      }));
      const nextProject = updateSceneHelper(state.project, (s) => ({
        ...s,
        characters: [...s.characters, cloned]
      }));
      return commitProjectChange(state, "Duplicar personaje", nextProject, {
        selectedCharacterId: newId,
        selectedAttachmentId: cloned.attachments[0]?.id ?? null,
        statusMessage: `Personaje duplicado: ${cloned.name}`
      });
    }),

  updateCharacter: (characterId, updater) =>
    set((state) => {
      const nextProject = updateSceneHelper(state.project, (s) => ({
        ...s,
        characters: s.characters.map((c) => (c.id === characterId ? updater(c) : c))
      }));
      return commitProjectChange(state, "Editar personaje", nextProject);
    }),

  removeCharacter: (characterId) =>
    set((state) => {
      const nextProject = updateSceneHelper(state.project, (s) => ({
        ...s,
        characters: s.characters.filter((c) => c.id !== characterId)
      }));
      const nextScene = nextProject.scenes.find((s) => s.id === nextProject.activeSceneId);
      return commitProjectChange(state, "Eliminar personaje", nextProject, {
        selectedCharacterId: nextScene?.characters[0]?.id ?? "",
        selectedAttachmentId: null
      });
    }),

  setCharacterControllerMode: (characterId, mode) =>
    set((state) => ({
      project: updateSceneHelper(state.project, (s) => ({
        ...s,
        characters: s.characters.map((c) =>
          c.id === characterId ? { ...c, controllerMode: mode } : c
        )
      }))
    })),

  addAttachment: (characterId, attachment) =>
    set((state) => {
      const nextProject = updateSceneHelper(state.project, (s) => ({
        ...s,
        characters: s.characters.map((c) =>
          c.id === characterId ? { ...c, attachments: [...c.attachments, attachment] } : c
        )
      }));
      return commitProjectChange(state, "Añadir accesorio", nextProject, {
        selectedAttachmentId: attachment.id
      });
    }),

  duplicateAttachment: (characterId, attachmentId) =>
    set((state) => {
      const scene = state.project.scenes.find((s) => s.id === state.project.activeSceneId);
      const char = scene?.characters.find((c) => c.id === characterId);
      const source = char?.attachments.find((a) => a.id === attachmentId);
      if (!source) return state;
      const cloned = createSnapshotClone(source);
      cloned.id = `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      cloned.name = `${source.name} (Copia)`;
      cloned.position = [
        Number((source.position[0] + 0.08).toFixed(3)),
        source.position[1],
        source.position[2]
      ];
      const nextProject = updateSceneHelper(state.project, (s) => ({
        ...s,
        characters: s.characters.map((c) =>
          c.id === characterId ? { ...c, attachments: [...c.attachments, cloned] } : c
        )
      }));
      return commitProjectChange(state, "Duplicar accesorio", nextProject, {
        selectedAttachmentId: cloned.id,
        statusMessage: `Accesorio duplicado: ${cloned.name}`
      });
    }),

  updateAttachment: (characterId, attachmentId, updater) =>
    set((state) => {
      const nextProject = updateSceneHelper(state.project, (s) => ({
        ...s,
        characters: s.characters.map((c) =>
          c.id === characterId
            ? {
                ...c,
                attachments: c.attachments.map((a) => (a.id === attachmentId ? updater(a) : a))
              }
            : c
        )
      }));
      return commitProjectChange(state, "Editar accesorio", nextProject);
    }),

  removeAttachment: (characterId, attachmentId) =>
    set((state) => {
      const nextProject = updateSceneHelper(state.project, (s) => ({
        ...s,
        characters: s.characters.map((c) =>
          c.id === characterId
            ? { ...c, attachments: c.attachments.filter((a) => a.id !== attachmentId) }
            : c
        )
      }));
      return commitProjectChange(state, "Eliminar accesorio", nextProject, {
        selectedAttachmentId:
          state.selectedAttachmentId === attachmentId ? null : state.selectedAttachmentId
      });
    }),

  setActiveScene: (sceneId, recordHistory = true) =>
    set((state) => {
      if (state.project.activeSceneId === sceneId) return state;
      if (!state.project.scenes.some((s) => s.id === sceneId)) return state;
      const nextProject: VRMStageProject = {
        ...state.project,
        activeSceneId: sceneId
      };
      const sel = resolveValidSelection(nextProject, state.selectedCharacterId, state.selectedAttachmentId);
      const nextScene = nextProject.scenes.find((s) => s.id === sceneId);
      const nextDlgId =
        nextScene?.activeDialogueId &&
        nextProject.dialogues.some((d) => d.id === nextScene.activeDialogueId)
          ? nextScene.activeDialogueId
          : nextProject.dialogues.some((d) => d.id === state.selectedDialogueId)
            ? state.selectedDialogueId
            : nextProject.dialogues[0]?.id ?? "";
      const extra = {
        ...sel,
        selectedTriggerId: nextScene?.triggers?.[0]?.id ?? null,
        selectedPropId: nextScene?.props?.[0]?.id ?? null,
        selectedDialogueId: nextDlgId
      };
      if (recordHistory) {
        return commitProjectChange(state, "Cambiar escena", nextProject, extra);
      }
      return { project: nextProject, ...extra };
    }),

  addScene: (name) =>
    set((state) => {
      const base =
        state.project.scenes.find((s) => s.id === state.project.activeSceneId) ??
        state.project.scenes[0] ??
        createSampleProject().scenes[0];
      const nextNum = state.project.scenes.length + 1;
      const newId = `scene_${nextNum}_${Date.now().toString(36).slice(-4)}`;
      const cloned: SceneDefinition = {
        ...createSnapshotClone(base),
        id: newId,
        name: name?.trim() || `Escena ${nextNum}`
      };
      const nextProject: VRMStageProject = {
        ...state.project,
        scenes: [...state.project.scenes, cloned],
        activeSceneId: newId
      };
      const sel = resolveValidSelection(nextProject, state.selectedCharacterId, state.selectedAttachmentId);
      return commitProjectChange(state, "Nueva escena", nextProject, {
        ...sel,
        statusMessage: `Escena creada: ${cloned.name}`
      });
    }),

  duplicateActiveScene: () =>
    set((state) => {
      const active =
        state.project.scenes.find((s) => s.id === state.project.activeSceneId) ??
        state.project.scenes[0];
      if (!active) return state;
      const newId = `scene_copy_${Date.now().toString(36).slice(-5)}`;
      const cloned: SceneDefinition = {
        ...createSnapshotClone(active),
        id: newId,
        name: `${active.name} (Copia)`
      };
      const nextProject: VRMStageProject = {
        ...state.project,
        scenes: [...state.project.scenes, cloned],
        activeSceneId: newId
      };
      const sel = resolveValidSelection(nextProject, state.selectedCharacterId, state.selectedAttachmentId);
      return commitProjectChange(state, "Duplicar escena", nextProject, {
        ...sel,
        statusMessage: `Escena duplicada: ${cloned.name}`
      });
    }),

  removeScene: (sceneId) =>
    set((state) => {
      if (state.project.scenes.length <= 1) return state;
      const remaining = state.project.scenes.filter((s) => s.id !== sceneId);
      if (remaining.length === state.project.scenes.length) return state;
      const nextActive =
        state.project.activeSceneId === sceneId ? remaining[0].id : state.project.activeSceneId;
      const nextProject: VRMStageProject = {
        ...state.project,
        scenes: remaining,
        activeSceneId: nextActive
      };
      const sel = resolveValidSelection(nextProject, state.selectedCharacterId, state.selectedAttachmentId);
      return commitProjectChange(state, "Eliminar escena", nextProject, {
        ...sel,
        statusMessage: "Escena eliminada"
      });
    }),

  updateActiveScene: (updater) =>
    set((state) =>
      commitProjectChange(state, "Editar escena", updateSceneHelper(state.project, updater))
    ),

  applyLightingPreset: (preset) =>
    set((state) =>
      commitProjectChange(
        state,
        "Cambiar iluminación",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          lighting: {
            ...LIGHTING_PRESETS[preset],
            dynamicLights: s.lighting.dynamicLights
          }
        }))
      )
    ),

  updateLighting: (patch) =>
    set((state) =>
      commitProjectChange(
        state,
        "Ajustar iluminación",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          lighting: { ...s.lighting, ...patch }
        }))
      )
    ),

  updateDynamicLight: (lightId, updater) =>
    set((state) =>
      commitProjectChange(
        state,
        "Mover luz dinámica",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          lighting: {
            ...s.lighting,
            dynamicLights: s.lighting.dynamicLights.map((l) =>
              l.id === lightId ? updater(l) : l
            )
          }
        }))
      )
    ),

  updateCollider: (colliderId, updater) =>
    set((state) =>
      commitProjectChange(
        state,
        "Editar colisionador",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          physics: {
            ...s.physics,
            colliders: s.physics.colliders.map((c) => (c.id === colliderId ? updater(c) : c))
          }
        }))
      )
    ),

  addSceneTrigger: (partial) =>
    set((state) => {
      const scene = state.project.scenes.find((s) => s.id === state.project.activeSceneId);
      const existing = scene?.triggers ?? [];
      const idx = existing.length + 1;
      const id = partial?.id ?? `trig_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const trigger: SceneTrigger = {
        id,
        name: partial?.name ?? `Trigger ${idx}`,
        enabled: partial?.enabled ?? true,
        once: partial?.once ?? false,
        kind: partial?.kind ?? "interact",
        position: partial?.position ?? [Number(((idx - 1) * 0.8 % 2.4).toFixed(2)), 0, 0],
        radius: partial?.radius ?? 1.6,
        promptLabel: partial?.promptLabel ?? "Interactuar",
        color: partial?.color ?? "#f59e0b",
        actions: partial?.actions ?? [{ type: "notify", message: "¡Trigger activado!" }]
      };
      return commitProjectChange(
        state,
        "Añadir trigger 3D",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          triggers: [...(s.triggers ?? []), trigger]
        })),
        {
          selectedTriggerId: id,
          gizmoTargetKind: "trigger",
          statusMessage: `Trigger creado: ${trigger.name}`
        }
      );
    }),

  updateSceneTrigger: (triggerId, updater) =>
    set((state) =>
      commitProjectChange(
        state,
        "Editar trigger 3D",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          triggers: (s.triggers ?? []).map((t) => (t.id === triggerId ? updater(t) : t))
        }))
      )
    ),

  duplicateSceneTrigger: (triggerId) =>
    set((state) => {
      const scene = state.project.scenes.find((s) => s.id === state.project.activeSceneId);
      const orig = scene?.triggers?.find((t) => t.id === triggerId);
      if (!orig) return state;
      const newId = `trig_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const clone: SceneTrigger = {
        ...createSnapshotClone(orig),
        id: newId,
        name: `${orig.name} (Copia)`,
        position: [
          Number((orig.position[0] + 1.1).toFixed(2)),
          orig.position[1],
          orig.position[2]
        ]
      };
      return commitProjectChange(
        state,
        "Duplicar trigger 3D",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          triggers: [...(s.triggers ?? []), clone]
        })),
        {
          selectedTriggerId: newId,
          gizmoTargetKind: "trigger",
          statusMessage: `Trigger duplicado: ${clone.name}`
        }
      );
    }),

  removeSceneTrigger: (triggerId) =>
    set((state) => {
      const scene = state.project.scenes.find((s) => s.id === state.project.activeSceneId);
      const nextTriggers = (scene?.triggers ?? []).filter((t) => t.id !== triggerId);
      const nextSelected =
        state.selectedTriggerId === triggerId ? nextTriggers[0]?.id ?? null : state.selectedTriggerId;
      return commitProjectChange(
        state,
        "Eliminar trigger 3D",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          triggers: nextTriggers
        })),
        {
          selectedTriggerId: nextSelected,
          gizmoTargetKind:
            state.gizmoTargetKind === "trigger" && !nextSelected ? "character" : state.gizmoTargetKind
        }
      );
    }),

  addSceneProp: (partial) => {
    let createdId = "";
    set((state) => {
      const scene = state.project.scenes.find((s) => s.id === state.project.activeSceneId);
      const existing = scene?.props ?? [];
      const idx = existing.length + 1;
      const kind = partial?.kind ?? "builtin_prop";
      const builtinId = partial?.builtinProp ?? "chest";
      const meta = getBuiltinScenePropMeta(builtinId);
      const id =
        partial?.id ?? `prop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      createdId = id;
      const offsetX = Number((((idx - 1) % 5) * 0.9 - (idx > 1 ? 0.5 : 0)).toFixed(2));
      const prop: SceneProp = {
        id,
        name: partial?.name ?? (kind === "glb_asset" ? `Objeto GLB ${idx}` : meta.label),
        kind,
        visible: partial?.visible ?? true,
        position: partial?.position ?? [offsetX, 0, -1.0],
        rotationDeg: partial?.rotationDeg ?? [0, 0, 0],
        scale: partial?.scale ?? [1, 1, 1],
        ...(kind === "builtin_prop" ? { builtinProp: builtinId } : {}),
        ...(partial?.assetId ? { assetId: partial.assetId } : {}),
        color: partial?.color ?? meta.defaultColor,
        solid: partial?.solid ?? true,
        ...(partial?.colliderSize ? { colliderSize: partial.colliderSize } : {}),
        ...(partial?.shaderOverride ? { shaderOverride: partial.shaderOverride } : {})
      };
      return commitProjectChange(
        state,
        "Añadir objeto 3D",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          props: [...(s.props ?? []), prop]
        })),
        {
          selectedPropId: id,
          gizmoTargetKind: "prop",
          statusMessage: `Objeto 3D añadido: ${prop.name}`
        }
      );
    });
    return createdId;
  },

  updateSceneProp: (propId, updater) =>
    set((state) =>
      commitProjectChange(
        state,
        "Editar objeto 3D",
        updateSceneHelper(state.project, (s) => {
          const prevProp = (s.props ?? []).find((p) => p.id === propId);
          if (!prevProp) return s;
          const nextProp = updater(prevProp);
          const posChanged =
            nextProp.position[0] !== prevProp.position[0] ||
            nextProp.position[1] !== prevProp.position[1] ||
            nextProp.position[2] !== prevProp.position[2];
          return {
            ...s,
            props: (s.props ?? []).map((p) => (p.id === propId ? nextProp : p)),
            triggers: posChanged
              ? (s.triggers ?? []).map((t) =>
                  t.linkedPropId === propId
                    ? { ...t, position: [...nextProp.position] as [number, number, number] }
                    : t
                )
              : s.triggers
          };
        })
      )
    ),

  duplicateSceneProp: (propId) =>
    set((state) => {
      const scene = state.project.scenes.find((s) => s.id === state.project.activeSceneId);
      const orig = scene?.props?.find((p) => p.id === propId);
      if (!orig) return state;
      const newId = `prop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const clone: SceneProp = {
        ...createSnapshotClone(orig),
        id: newId,
        name: `${orig.name} (Copia)`,
        position: [
          Number((orig.position[0] + 0.6).toFixed(2)),
          orig.position[1],
          orig.position[2]
        ]
      };
      return commitProjectChange(
        state,
        "Duplicar objeto 3D",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          props: [...(s.props ?? []), clone]
        })),
        {
          selectedPropId: newId,
          gizmoTargetKind: "prop",
          statusMessage: `Objeto 3D duplicado: ${clone.name}`
        }
      );
    }),

  removeSceneProp: (propId) =>
    set((state) => {
      const scene = state.project.scenes.find((s) => s.id === state.project.activeSceneId);
      const nextProps = (scene?.props ?? []).filter((p) => p.id !== propId);
      const nextSelected =
        state.selectedPropId === propId ? nextProps[0]?.id ?? null : state.selectedPropId;
      return commitProjectChange(
        state,
        "Eliminar objeto 3D",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          props: nextProps,
          triggers: (s.triggers ?? []).map((t) =>
            t.linkedPropId === propId ? { ...t, linkedPropId: undefined } : t
          )
        })),
        {
          selectedPropId: nextSelected,
          gizmoTargetKind:
            state.gizmoTargetKind === "prop" && !nextSelected ? "character" : state.gizmoTargetKind
        }
      );
    }),

  linkPropToTrigger: (propId, preset) => {
    let createdTriggerId: string | null = null;
    set((state) => {
      const scene = state.project.scenes.find((s) => s.id === state.project.activeSceneId);
      const prop = scene?.props?.find((p) => p.id === propId);
      if (!scene || !prop) return state;
      const resolvedPreset = preset ?? getDefaultInteractionPresetForProp(prop);
      const otherScene = state.project.scenes.find((s) => s.id !== scene.id);
      const trigger = createTriggerForProp(prop, resolvedPreset, {
        firstItemId: state.project.items?.[0]?.id,
        targetSceneId: otherScene?.id ?? scene.id,
        firstDialogueId: state.project.dialogues[0]?.id
      });
      createdTriggerId = trigger.id;
      return commitProjectChange(
        state,
        "Vincular trigger a prop 3D",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          triggers: [...(s.triggers ?? []), trigger]
        })),
        {
          selectedTriggerId: trigger.id,
          statusMessage: `Interacción vinculada: ${trigger.name}`
        }
      );
    });
    return createdTriggerId;
  },

  addCameraBookmark: (name, shot) =>
    set((state) => {
      const cleanName = name.trim() || "Vista guardada";
      const id = `cam_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const bookmark: CameraBookmark = { id, name: cleanName, shot };
      return commitProjectChange(
        state,
        "Guardar marcador de cámara",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          cameraBookmarks: [...(s.cameraBookmarks ?? []), bookmark]
        }))
      );
    }),

  updateCameraBookmark: (bookmarkId, updater) =>
    set((state) =>
      commitProjectChange(
        state,
        "Editar marcador de cámara",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          cameraBookmarks: (s.cameraBookmarks ?? []).map((b) =>
            b.id === bookmarkId ? updater(b) : b
          )
        }))
      )
    ),

  removeCameraBookmark: (bookmarkId) =>
    set((state) =>
      commitProjectChange(
        state,
        "Eliminar marcador de cámara",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          cameraBookmarks: (s.cameraBookmarks ?? []).filter((b) => b.id !== bookmarkId)
        }))
      )
    ),

  updatePostFx: (patch) =>
    set((state) =>
      commitProjectChange(
        state,
        "Ajustar post-procesado",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          postFx: { ...s.postFx, ...patch }
        }))
      )
    ),

  setSceneParticles: (sceneParticles) =>
    set((state) =>
      commitProjectChange(
        state,
        "Cambiar partículas",
        updateSceneHelper(state.project, (s) => ({ ...s, sceneParticles }))
      )
    ),

  updatePhysics: (patch) =>
    set((state) =>
      commitProjectChange(
        state,
        "Ajustar físicas",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          physics: { ...s.physics, ...patch }
        }))
      )
    ),

  updateSceneAudio: (patch) =>
    set((state) =>
      commitProjectChange(
        state,
        "Ajustar audio",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          audio: { ...(s.audio ?? DEFAULT_SCENE_AUDIO), ...patch }
        }))
      )
    ),

  addCinematicChain: (name) => {
    const id = `cin_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    set((state) => {
      const nextIndex = state.project.cinematics.length + 1;
      const chain: CinematicChain = {
        id,
        name: name?.trim() || `Cinemática ${nextIndex}`,
        steps: []
      };
      return commitProjectChange(
        state,
        "Crear cinemática",
        {
          ...state.project,
          cinematics: [...state.project.cinematics, chain]
        },
        {
          selectedCinematicId: id,
          selectedCinematicStepId: null
        }
      );
    });
    return id;
  },

  updateCinematic: (cinematicId, updater) =>
    set((state) =>
      commitProjectChange(state, "Editar cinemática", {
        ...state.project,
        cinematics: state.project.cinematics.map((c) => (c.id === cinematicId ? updater(c) : c))
      })
    ),

  addCinematicStep: (cinematicId, step) =>
    set((state) =>
      commitProjectChange(state, "Añadir paso cinemática", {
        ...state.project,
        cinematics: state.project.cinematics.map((c) =>
          c.id === cinematicId ? { ...c, steps: [...c.steps, step] } : c
        )
      })
    ),

  addDialogueGraph: (name) => {
    const id = `dlg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    set((state) => {
      const activeScene =
        state.project.scenes.find((s) => s.id === state.project.activeSceneId) ??
        state.project.scenes[0];
      const firstChar = activeScene?.characters[0];
      const nextIndex = state.project.dialogues.length + 1;
      const graph: DialogueGraph = {
        id,
        name: name?.trim() || `Diálogo ${nextIndex}`,
        nodes: [
          {
            id: `say_${Date.now().toString(36)}`,
            type: "say",
            speakerId: firstChar?.id ?? "narrador",
            speakerName: firstChar?.name ?? "Narrador",
            expression: "neutral",
            animation: "talk",
            text: "Nueva línea de diálogo..."
          }
        ]
      };
      return commitProjectChange(
        state,
        "Crear diálogo",
        {
          ...state.project,
          dialogues: [...state.project.dialogues, graph]
        },
        {
          selectedDialogueId: id,
          statusMessage: `Guion creado: ${graph.name}`
        }
      );
    });
    return id;
  },

  duplicateDialogueGraph: (dialogueId) => {
    let createdId: string | null = null;
    set((state) => {
      const src = state.project.dialogues.find((d) => d.id === dialogueId);
      if (!src) return state;
      const newId = `dlg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      createdId = newId;
      const cloned: DialogueGraph = {
        ...createSnapshotClone(src),
        id: newId,
        name: `${src.name} (Copia)`
      };
      return commitProjectChange(
        state,
        "Duplicar diálogo",
        {
          ...state.project,
          dialogues: [...state.project.dialogues, cloned]
        },
        {
          selectedDialogueId: newId,
          statusMessage: `Guion duplicado: ${cloned.name}`
        }
      );
    });
    return createdId;
  },

  renameDialogueGraph: (dialogueId, name) =>
    set((state) =>
      commitProjectChange(state, "Renombrar diálogo", {
        ...state.project,
        dialogues: state.project.dialogues.map((d) =>
          d.id === dialogueId ? { ...d, name } : d
        )
      })
    ),

  removeDialogueGraph: (dialogueId) =>
    set((state) => {
      if (state.project.dialogues.length <= 1) return state;
      const remaining = state.project.dialogues.filter((d) => d.id !== dialogueId);
      if (remaining.length === state.project.dialogues.length) return state;
      const fallbackId = remaining[0].id;
      const nextScenes = state.project.scenes.map((s) =>
        s.activeDialogueId === dialogueId ? { ...s, activeDialogueId: fallbackId } : s
      );
      return commitProjectChange(
        state,
        "Eliminar diálogo",
        {
          ...state.project,
          dialogues: remaining,
          scenes: nextScenes
        },
        {
          selectedDialogueId:
            state.selectedDialogueId === dialogueId ? fallbackId : state.selectedDialogueId,
          statusMessage: "Guion eliminado"
        }
      );
    }),

  setSceneActiveDialogue: (dialogueId) =>
    set((state) => {
      if (!state.project.dialogues.some((d) => d.id === dialogueId)) return state;
      return commitProjectChange(
        state,
        "Establecer diálogo inicial",
        updateSceneHelper(state.project, (s) => ({
          ...s,
          activeDialogueId: dialogueId
        })),
        {
          statusMessage: "Diálogo inicial de la escena actualizado."
        }
      );
    }),

  updateDialogueGraph: (graph) =>
    set((state) =>
      commitProjectChange(state, "Editar diálogo", {
        ...state.project,
        dialogues: state.project.dialogues.map((d) => (d.id === graph.id ? graph : d))
      })
    ),

  setProjectVariable: (name, value) =>
    set((state) =>
      commitProjectChange(state, "Editar variable", {
        ...state.project,
        variables: { ...(state.project.variables ?? {}), [name]: value }
      })
    ),

  removeProjectVariable: (name) =>
    set((state) => {
      const next = { ...(state.project.variables ?? {}) };
      delete next[name];
      return commitProjectChange(state, "Eliminar variable", {
        ...state.project,
        variables: next
      });
    }),

  addQuest: (quest) =>
    set((state) =>
      commitProjectChange(state, "Añadir misión", {
        ...state.project,
        quests: [...(state.project.quests ?? []), quest]
      })
    ),

  updateQuest: (questId, updater) =>
    set((state) =>
      commitProjectChange(state, "Editar misión", {
        ...state.project,
        quests: (state.project.quests ?? []).map((q) => (q.id === questId ? updater(q) : q))
      })
    ),

  removeQuest: (questId) =>
    set((state) =>
      commitProjectChange(state, "Eliminar misión", {
        ...state.project,
        quests: (state.project.quests ?? []).filter((q) => q.id !== questId)
      })
    ),

  addEventRule: (rule) =>
    set((state) =>
      commitProjectChange(state, "Añadir evento", {
        ...state.project,
        events: [...(state.project.events ?? []), rule]
      })
    ),

  updateEventRule: (ruleId, updater) =>
    set((state) =>
      commitProjectChange(state, "Editar evento", {
        ...state.project,
        events: (state.project.events ?? []).map((r) => (r.id === ruleId ? updater(r) : r))
      })
    ),

  removeEventRule: (ruleId) =>
    set((state) =>
      commitProjectChange(state, "Eliminar evento", {
        ...state.project,
        events: (state.project.events ?? []).filter((r) => r.id !== ruleId)
      })
    ),

  addItem: (item) =>
    set((state) =>
      commitProjectChange(state, "Añadir ítem RPG", {
        ...state.project,
        items: [...(state.project.items ?? []), item]
      })
    ),

  updateItem: (itemId, updater) =>
    set((state) =>
      commitProjectChange(state, "Editar ítem RPG", {
        ...state.project,
        items: (state.project.items ?? []).map((i) => (i.id === itemId ? updater(i) : i))
      })
    ),

  removeItem: (itemId) =>
    set((state) => {
      const nextStarting = { ...(state.project.startingInventory ?? {}) };
      delete nextStarting[itemId];
      const nextEquipped = (state.project.startingEquippedItems ?? []).filter(
        (id) => id !== itemId
      );
      return commitProjectChange(state, "Eliminar ítem RPG", {
        ...state.project,
        items: (state.project.items ?? []).filter((i) => i.id !== itemId),
        startingInventory: nextStarting,
        startingEquippedItems: nextEquipped
      });
    }),

  setStartingInventoryItem: (itemId, quantity) =>
    set((state) => {
      const nextStarting = { ...(state.project.startingInventory ?? {}) };
      const qty = Math.floor(quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        delete nextStarting[itemId];
      } else {
        nextStarting[itemId] = qty;
      }
      return commitProjectChange(state, "Editar inventario inicial", {
        ...state.project,
        startingInventory: nextStarting
      });
    }),

  toggleStartingEquippedItem: (itemId) =>
    set((state) => {
      const current = state.project.startingEquippedItems ?? [];
      const exists = current.includes(itemId);
      const nextEquipped = exists
        ? current.filter((id) => id !== itemId)
        : [...current, itemId];
      return commitProjectChange(state, "Editar equipo inicial", {
        ...state.project,
        startingEquippedItems: nextEquipped
      });
    }),

  addBattleEncounter: (encounter) =>
    set((state) =>
      commitProjectChange(state, "Añadir encuentro RPG", {
        ...state.project,
        battles: [...(state.project.battles ?? []), encounter]
      })
    ),

  updateBattleEncounter: (encounterId, updater) =>
    set((state) =>
      commitProjectChange(state, "Editar encuentro RPG", {
        ...state.project,
        battles: (state.project.battles ?? []).map((b) =>
          b.id === encounterId ? updater(b) : b
        )
      })
    ),

  removeBattleEncounter: (encounterId) =>
    set((state) =>
      commitProjectChange(state, "Eliminar encuentro RPG", {
        ...state.project,
        battles: (state.project.battles ?? []).filter((b) => b.id !== encounterId)
      })
    ),

  upsertStateMachine: (fsm) =>
    set((state) => {
      const list = state.project.stateMachines ?? [];
      const exists = list.some((m) => m.id === fsm.id || m.characterId === fsm.characterId);
      const next = exists
        ? list.map((m) => (m.id === fsm.id || m.characterId === fsm.characterId ? fsm : m))
        : [...list, fsm];
      return commitProjectChange(state, "Editar FSM", {
        ...state.project,
        stateMachines: next
      });
    }),

  removeStateMachine: (fsmId) =>
    set((state) =>
      commitProjectChange(state, "Eliminar FSM", {
        ...state.project,
        stateMachines: (state.project.stateMachines ?? []).filter((m) => m.id !== fsmId)
      })
    ),

  upsertNeuralBehavior: (nn) =>
    set((state) => {
      const list = state.project.neuralBehaviors ?? [];
      const exists = list.some((m) => m.id === nn.id || m.characterId === nn.characterId);
      const next = exists
        ? list.map((m) => (m.id === nn.id || m.characterId === nn.characterId ? nn : m))
        : [...list, nn];
      return commitProjectChange(state, "Editar IA neuronal", {
        ...state.project,
        neuralBehaviors: next
      });
    }),

  removeNeuralBehavior: (nnId) =>
    set((state) =>
      commitProjectChange(state, "Eliminar IA neuronal", {
        ...state.project,
        neuralBehaviors: (state.project.neuralBehaviors ?? []).filter((m) => m.id !== nnId)
      })
    )
}));

export function createDefaultBoneAttachment(
  partial: Partial<BoneAttachment> & Pick<BoneAttachment, "name" | "bone" | "kind">
): BoneAttachment {
  return {
    id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    visible: true,
    position: [0, 0, 0],
    rotationDeg: [0, 0, 0],
    scale: [1, 1, 1],
    shaderOverride: { ...DEFAULT_SHADER_OVERRIDE },
    physics: { ...DEFAULT_SPRING_PHYSICS },
    ...partial
  };
}

let lastProjectRef: VRMStageProject = useProjectStore.getState().project;

useProjectStore.subscribe((state) => {
  if (state.project === lastProjectRef) return;
  lastProjectRef = state.project;
  if (state.activeView === "editor" && state.activeProjectId && !state.isDirty) {
    useProjectStore.setState({ isDirty: true });
  }
});
