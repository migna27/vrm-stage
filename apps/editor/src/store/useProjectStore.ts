import { create } from "zustand";
import {
  createSampleProject,
  DEFAULT_SHADER_OVERRIDE,
  DEFAULT_SPRING_PHYSICS,
  LIGHTING_PRESETS,
  type AssetEntry,
  type BoneAttachment,
  type CharacterInstance,
  type CinematicChain,
  type CinematicStep,
  type ControllerMode,
  type DialogueGraph,
  type GameEventRule,
  type GameVariableValue,
  type LightingConfig,
  type LightingPresetId,
  type NeuralBehaviorConfig,
  type PhysicsWorldConfig,
  type PostFxConfig,
  type QuestDefinition,
  type RenderSettings,
  type SceneDefinition,
  type SceneParticlePreset,
  type StateMachineDefinition,
  type VRMStageProject
} from "@vrmstage/project-schema";

export type StudioTab = "character" | "assets" | "lighting" | "cinematics" | "dialogue" | "gameplay";

export interface EditorStore {
  project: VRMStageProject;
  assetBlobs: Map<string, Blob>;
  activeTab: StudioTab;
  selectedCharacterId: string;
  selectedAttachmentId: string | null;
  selectedCinematicId: string;
  isPlaying: boolean;
  isRecording: boolean;
  aiSimulationActive: boolean;
  fps: number;
  statusMessage: string | null;

  setActiveTab: (tab: StudioTab) => void;
  setSelectedCharacterId: (id: string) => void;
  setSelectedAttachmentId: (id: string | null) => void;
  setSelectedCinematicId: (id: string) => void;
  setPlaying: (playing: boolean) => void;
  setRecording: (recording: boolean) => void;
  setAiSimulationActive: (active: boolean) => void;
  setFps: (fps: number) => void;
  setStatusMessage: (msg: string | null) => void;

  loadProject: (project: VRMStageProject) => void;
  updateMetaTitle: (title: string) => void;
  updateRenderSettings: (patch: Partial<RenderSettings>) => void;

  // Asset Library
  addAsset: (entry: AssetEntry, blob?: Blob) => void;
  removeAsset: (assetId: string) => void;

  // Character Studio
  addCharacter: (name?: string, assetId?: string) => void;
  updateCharacter: (characterId: string, updater: (char: CharacterInstance) => CharacterInstance) => void;
  removeCharacter: (characterId: string) => void;
  setCharacterControllerMode: (characterId: string, mode: ControllerMode) => void;

  // Bone Attachments
  addAttachment: (characterId: string, attachment: BoneAttachment) => void;
  updateAttachment: (
    characterId: string,
    attachmentId: string,
    updater: (att: BoneAttachment) => BoneAttachment
  ) => void;
  removeAttachment: (characterId: string, attachmentId: string) => void;

  // Scene, Lighting, PostFX & Physics
  updateActiveScene: (updater: (scene: SceneDefinition) => SceneDefinition) => void;
  applyLightingPreset: (preset: LightingPresetId) => void;
  updateLighting: (patch: Partial<LightingConfig>) => void;
  updatePostFx: (patch: Partial<PostFxConfig>) => void;
  setSceneParticles: (preset: SceneParticlePreset) => void;
  updatePhysics: (patch: Partial<PhysicsWorldConfig>) => void;

  // Cinematics
  updateCinematic: (cinematicId: string, updater: (chain: CinematicChain) => CinematicChain) => void;
  addCinematicStep: (cinematicId: string, step: CinematicStep) => void;

  // Dialogue
  updateDialogueGraph: (graph: DialogueGraph) => void;

  // Phase 2: Variables, Quests, Events, FSMs & Neural Behaviors
  setProjectVariable: (name: string, value: GameVariableValue) => void;
  removeProjectVariable: (name: string) => void;
  addQuest: (quest: QuestDefinition) => void;
  updateQuest: (questId: string, updater: (q: QuestDefinition) => QuestDefinition) => void;
  removeQuest: (questId: string) => void;
  addEventRule: (rule: GameEventRule) => void;
  updateEventRule: (ruleId: string, updater: (r: GameEventRule) => GameEventRule) => void;
  removeEventRule: (ruleId: string) => void;
  upsertStateMachine: (fsm: StateMachineDefinition) => void;
  removeStateMachine: (fsmId: string) => void;
  upsertNeuralBehavior: (nn: NeuralBehaviorConfig) => void;
  removeNeuralBehavior: (nnId: string) => void;
}

const initialProject = createSampleProject();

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
  project: initialProject,
  assetBlobs: new Map(),
  activeTab: "character",
  selectedCharacterId: initialProject.scenes[0].characters[0].id,
  selectedAttachmentId: initialProject.scenes[0].characters[0].attachments[0]?.id ?? null,
  selectedCinematicId: initialProject.cinematics[0].id,
  isPlaying: false,
  isRecording: false,
  aiSimulationActive: false,
  fps: 60,
  statusMessage: null,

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
  setSelectedCinematicId: (selectedCinematicId) => set({ selectedCinematicId }),
  setPlaying: (isPlaying) => set({ isPlaying }),
  setRecording: (isRecording) => set({ isRecording }),
  setAiSimulationActive: (aiSimulationActive) => set({ aiSimulationActive }),
  setFps: (fps) => set({ fps }),
  setStatusMessage: (statusMessage) => set({ statusMessage }),

  loadProject: (project) =>
    set({
      project,
      selectedCharacterId: project.scenes[0]?.characters[0]?.id ?? "",
      selectedAttachmentId: project.scenes[0]?.characters[0]?.attachments[0]?.id ?? null,
      selectedCinematicId: project.cinematics[0]?.id ?? "",
      isPlaying: false
    }),

  updateMetaTitle: (title) =>
    set((state) => ({
      project: { ...state.project, meta: { ...state.project.meta, title } }
    })),

  updateRenderSettings: (patch) =>
    set((state) => ({
      project: {
        ...state.project,
        renderSettings: { ...state.project.renderSettings, ...patch }
      }
    })),

  addAsset: (entry, blob) =>
    set((state) => {
      const nextBlobs = new Map(state.assetBlobs);
      if (blob) nextBlobs.set(entry.id, blob);
      return {
        assetBlobs: nextBlobs,
        project: {
          ...state.project,
          assets: [entry, ...state.project.assets]
        }
      };
    }),

  removeAsset: (assetId) =>
    set((state) => {
      const nextBlobs = new Map(state.assetBlobs);
      nextBlobs.delete(assetId);
      return {
        assetBlobs: nextBlobs,
        project: {
          ...state.project,
          assets: state.project.assets.filter((a) => a.id !== assetId)
        }
      };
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
      return {
        selectedCharacterId: newId,
        selectedAttachmentId: null,
        project: updateSceneHelper(state.project, (s) => ({
          ...s,
          characters: [...s.characters, newChar]
        }))
      };
    }),

  updateCharacter: (characterId, updater) =>
    set((state) => ({
      project: updateSceneHelper(state.project, (s) => ({
        ...s,
        characters: s.characters.map((c) => (c.id === characterId ? updater(c) : c))
      }))
    })),

  removeCharacter: (characterId) =>
    set((state) => {
      const nextProject = updateSceneHelper(state.project, (s) => ({
        ...s,
        characters: s.characters.filter((c) => c.id !== characterId)
      }));
      const nextScene = nextProject.scenes.find((s) => s.id === nextProject.activeSceneId);
      return {
        project: nextProject,
        selectedCharacterId: nextScene?.characters[0]?.id ?? "",
        selectedAttachmentId: null
      };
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
    set((state) => ({
      selectedAttachmentId: attachment.id,
      project: updateSceneHelper(state.project, (s) => ({
        ...s,
        characters: s.characters.map((c) =>
          c.id === characterId ? { ...c, attachments: [...c.attachments, attachment] } : c
        )
      }))
    })),

  updateAttachment: (characterId, attachmentId, updater) =>
    set((state) => ({
      project: updateSceneHelper(state.project, (s) => ({
        ...s,
        characters: s.characters.map((c) =>
          c.id === characterId
            ? {
                ...c,
                attachments: c.attachments.map((a) => (a.id === attachmentId ? updater(a) : a))
              }
            : c
        )
      }))
    })),

  removeAttachment: (characterId, attachmentId) =>
    set((state) => ({
      selectedAttachmentId:
        state.selectedAttachmentId === attachmentId ? null : state.selectedAttachmentId,
      project: updateSceneHelper(state.project, (s) => ({
        ...s,
        characters: s.characters.map((c) =>
          c.id === characterId
            ? { ...c, attachments: c.attachments.filter((a) => a.id !== attachmentId) }
            : c
        )
      }))
    })),

  updateActiveScene: (updater) =>
    set((state) => ({
      project: updateSceneHelper(state.project, updater)
    })),

  applyLightingPreset: (preset) =>
    set((state) => ({
      project: updateSceneHelper(state.project, (s) => ({
        ...s,
        lighting: {
          ...LIGHTING_PRESETS[preset],
          dynamicLights: s.lighting.dynamicLights
        }
      }))
    })),

  updateLighting: (patch) =>
    set((state) => ({
      project: updateSceneHelper(state.project, (s) => ({
        ...s,
        lighting: { ...s.lighting, ...patch }
      }))
    })),

  updatePostFx: (patch) =>
    set((state) => ({
      project: updateSceneHelper(state.project, (s) => ({
        ...s,
        postFx: { ...s.postFx, ...patch }
      }))
    })),

  setSceneParticles: (sceneParticles) =>
    set((state) => ({
      project: updateSceneHelper(state.project, (s) => ({ ...s, sceneParticles }))
    })),

  updatePhysics: (patch) =>
    set((state) => ({
      project: updateSceneHelper(state.project, (s) => ({
        ...s,
        physics: { ...s.physics, ...patch }
      }))
    })),

  updateCinematic: (cinematicId, updater) =>
    set((state) => ({
      project: {
        ...state.project,
        cinematics: state.project.cinematics.map((c) => (c.id === cinematicId ? updater(c) : c))
      }
    })),

  addCinematicStep: (cinematicId, step) =>
    set((state) => ({
      project: {
        ...state.project,
        cinematics: state.project.cinematics.map((c) =>
          c.id === cinematicId ? { ...c, steps: [...c.steps, step] } : c
        )
      }
    })),

  updateDialogueGraph: (graph) =>
    set((state) => ({
      project: {
        ...state.project,
        dialogues: state.project.dialogues.map((d) => (d.id === graph.id ? graph : d))
      }
    })),

  setProjectVariable: (name, value) =>
    set((state) => ({
      project: {
        ...state.project,
        variables: { ...(state.project.variables ?? {}), [name]: value }
      }
    })),

  removeProjectVariable: (name) =>
    set((state) => {
      const next = { ...(state.project.variables ?? {}) };
      delete next[name];
      return { project: { ...state.project, variables: next } };
    }),

  addQuest: (quest) =>
    set((state) => ({
      project: {
        ...state.project,
        quests: [...(state.project.quests ?? []), quest]
      }
    })),

  updateQuest: (questId, updater) =>
    set((state) => ({
      project: {
        ...state.project,
        quests: (state.project.quests ?? []).map((q) => (q.id === questId ? updater(q) : q))
      }
    })),

  removeQuest: (questId) =>
    set((state) => ({
      project: {
        ...state.project,
        quests: (state.project.quests ?? []).filter((q) => q.id !== questId)
      }
    })),

  addEventRule: (rule) =>
    set((state) => ({
      project: {
        ...state.project,
        events: [...(state.project.events ?? []), rule]
      }
    })),

  updateEventRule: (ruleId, updater) =>
    set((state) => ({
      project: {
        ...state.project,
        events: (state.project.events ?? []).map((r) => (r.id === ruleId ? updater(r) : r))
      }
    })),

  removeEventRule: (ruleId) =>
    set((state) => ({
      project: {
        ...state.project,
        events: (state.project.events ?? []).filter((r) => r.id !== ruleId)
      }
    })),

  upsertStateMachine: (fsm) =>
    set((state) => {
      const list = state.project.stateMachines ?? [];
      const exists = list.some((m) => m.id === fsm.id || m.characterId === fsm.characterId);
      const next = exists
        ? list.map((m) => (m.id === fsm.id || m.characterId === fsm.characterId ? fsm : m))
        : [...list, fsm];
      return { project: { ...state.project, stateMachines: next } };
    }),

  removeStateMachine: (fsmId) =>
    set((state) => ({
      project: {
        ...state.project,
        stateMachines: (state.project.stateMachines ?? []).filter((m) => m.id !== fsmId)
      }
    })),

  upsertNeuralBehavior: (nn) =>
    set((state) => {
      const list = state.project.neuralBehaviors ?? [];
      const exists = list.some((m) => m.id === nn.id || m.characterId === nn.characterId);
      const next = exists
        ? list.map((m) => (m.id === nn.id || m.characterId === nn.characterId ? nn : m))
        : [...list, nn];
      return { project: { ...state.project, neuralBehaviors: next } };
    }),

  removeNeuralBehavior: (nnId) =>
    set((state) => ({
      project: {
        ...state.project,
        neuralBehaviors: (state.project.neuralBehaviors ?? []).filter((m) => m.id !== nnId)
      }
    }))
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
