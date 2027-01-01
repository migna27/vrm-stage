export type Vec3 = [number, number, number];

export type VrmBoneName =
  | "hips"
  | "spine"
  | "chest"
  | "upperChest"
  | "neck"
  | "head"
  | "leftShoulder"
  | "leftUpperArm"
  | "leftLowerArm"
  | "leftHand"
  | "rightShoulder"
  | "rightUpperArm"
  | "rightLowerArm"
  | "rightHand"
  | "leftUpperLeg"
  | "leftLowerLeg"
  | "leftFoot"
  | "rightUpperLeg"
  | "rightLowerLeg"
  | "rightFoot";

export const VRM_BONE_LIST: { id: VrmBoneName; label: string }[] = [
  { id: "head", label: "Cabeza (head)" },
  { id: "neck", label: "Cuello (neck)" },
  { id: "chest", label: "Pecho / Espalda (chest)" },
  { id: "upperChest", label: "Pecho Superior (upperChest)" },
  { id: "spine", label: "Columna (spine)" },
  { id: "hips", label: "Cadera (hips)" },
  { id: "rightHand", label: "Mano Derecha (rightHand)" },
  { id: "leftHand", label: "Mano Izquierda (leftHand)" },
  { id: "rightLowerArm", label: "Antebrazo Der. (rightLowerArm)" },
  { id: "leftLowerArm", label: "Antebrazo Izq. (leftLowerArm)" },
  { id: "rightUpperArm", label: "Brazo Der. (rightUpperArm)" },
  { id: "leftUpperArm", label: "Brazo Izq. (leftUpperArm)" },
  { id: "rightShoulder", label: "Hombro Der. (rightShoulder)" },
  { id: "leftShoulder", label: "Hombro Izq. (leftShoulder)" },
  { id: "rightUpperLeg", label: "Muslo Der. (rightUpperLeg)" },
  { id: "leftUpperLeg", label: "Muslo Izq. (leftUpperLeg)" },
  { id: "rightLowerLeg", label: "Pierna Der. (rightLowerLeg)" },
  { id: "leftLowerLeg", label: "Pierna Izq. (leftLowerLeg)" },
  { id: "rightFoot", label: "Pie Der. (rightFoot)" },
  { id: "leftFoot", label: "Pie Izq. (leftFoot)" }
];

export type AssetKind = "vrm" | "glb" | "vrma" | "texture" | "video" | "shader" | "onnx" | "audio";

export interface AssetEntry {
  id: string;
  name: string;
  kind: AssetKind;
  /** Runtime URL (blob:, asset://, or relative assets/ path in exported bundle) */
  url: string;
  /** Optional relative path inside project bundle (e.g. assets/hana.vrm) */
  bundlePath?: string;
  sizeBytes?: number;
  addedAt: string;
}

export type ShaderPresetId =
  | "original"
  | "hologram"
  | "neon_emissive"
  | "crystal_ghost"
  | "rim_glow"
  | "toon_flat"
  | "custom_glsl";

export interface ShaderOverrideConfig {
  preset: ShaderPresetId;
  color: string;
  secondaryColor: string;
  intensity: number;
  rimPower: number;
  opacity: number;
  speed: number;
  customFragmentGlsl?: string;
  customVertexGlsl?: string;
}

export interface SpringPhysicsConfig {
  enabled: boolean;
  stiffness: number;
  damping: number;
  gravityScale: number;
  windScale: number;
  maxAngleDeg: number;
}

export type ParticlePresetId =
  | "sparkles"
  | "fire"
  | "sakura"
  | "aura"
  | "snow"
  | "rain"
  | "custom";

export interface ParticleEmitterConfig {
  preset: ParticlePresetId;
  color: string;
  secondaryColor: string;
  count: number;
  size: number;
  speed: number;
  spread: number;
  gravity: number;
  opacity: number;
}

export interface DynamicLightConfig {
  kind: "point" | "spot";
  color: string;
  intensity: number;
  distance: number;
}

export type BuiltinAccessoryId =
  | "halo"
  | "wings"
  | "energy_sword"
  | "horns"
  | "floating_orb"
  | "cat_ears"
  | "visor"
  | "cape_ribbon";

export type BoneAttachmentKind = "builtin_prop" | "glb_asset" | "particles" | "light";

export interface BoneAttachment {
  id: string;
  name: string;
  bone: VrmBoneName;
  kind: BoneAttachmentKind;
  visible: boolean;
  position: Vec3;
  rotationDeg: Vec3;
  scale: Vec3;
  builtinProp?: BuiltinAccessoryId;
  assetId?: string;
  shaderOverride?: ShaderOverrideConfig;
  physics?: SpringPhysicsConfig;
  particles?: ParticleEmitterConfig;
  light?: DynamicLightConfig;
}

export type ExpressionPresetName =
  | "neutral"
  | "happy"
  | "angry"
  | "sad"
  | "relaxed"
  | "surprised";

export type ProceduralAnimName =
  | "idle"
  | "walk"
  | "run"
  | "wave"
  | "talk"
  | "nod"
  | "happy_jump"
  | "dramatic_pose";

export interface CustomExpressionPreset {
  id: string;
  name: string;
  weights: Record<string, number>;
}

export interface CustomPosePreset {
  id: string;
  name: string;
  bones: Partial<Record<VrmBoneName, Vec3>>;
}

export type ControllerMode = "vn_stage" | "third_person";

export interface CharacterInstance {
  id: string;
  name: string;
  /** "builtin:demo-humanoid" or an AssetEntry.id with kind === "vrm" */
  assetId: string;
  position: Vec3;
  rotationYDeg: number;
  scale: number;
  expression: ExpressionPresetName;
  expressionWeights: Record<string, number>;
  customExpressions: CustomExpressionPreset[];
  /** Additive per-bone pose offsets in degrees [degX, degY, degZ] */
  poseOverrides?: Partial<Record<VrmBoneName, Vec3>>;
  /** User-saved custom pose presets */
  customPoses?: CustomPosePreset[];
  /** ProceduralAnimName or `vrma:<assetId>` */
  animation: string;
  controllerMode: ControllerMode;
  shaderOverride: ShaderOverrideConfig;
  attachments: BoneAttachment[];
  springBoneWindScale: number;
  lookAtCamera: boolean;
}

export interface SceneCollider {
  id: string;
  name: string;
  shape: "box" | "sphere";
  position: Vec3;
  size: Vec3;
}

export interface PhysicsWorldConfig {
  gravity: number;
  wind: Vec3;
  windTurbulence: number;
  groundY: number;
  stageRadius: number;
  colliders: SceneCollider[];
}

export type LightingPresetId =
  | "sunny_day"
  | "anime_sunset"
  | "neon_night"
  | "studio"
  | "dramatic";

export interface SceneDynamicLight {
  id: string;
  name: string;
  enabled: boolean;
  kind: "point" | "spot";
  position: Vec3;
  color: string;
  intensity: number;
  distance: number;
}

export interface LightingConfig {
  preset: LightingPresetId;
  keyColor: string;
  keyIntensity: number;
  keyAzimuthDeg: number;
  keyElevationDeg: number;
  fillColor: string;
  fillIntensity: number;
  rimColor: string;
  rimIntensity: number;
  skyTopColor: string;
  skyBottomColor: string;
  groundColor: string;
  fogEnabled: boolean;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  shadowsEnabled: boolean;
  dynamicLights: SceneDynamicLight[];
}

export interface PostFxConfig {
  bloomEnabled: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  vignetteEnabled: boolean;
  vignetteIntensity: number;
  exposure: number;
}

export type SceneParticlePreset = "none" | "sakura" | "dust" | "rain" | "snow";

export type AspectRatioPreset = "free" | "16:9" | "16:10" | "21:9" | "4:3";
export type ResolutionPreset = "720p" | "1080p" | "1440p" | "native";
export type QualityPreset = "low" | "medium" | "high";

export interface RenderSettings {
  aspectRatio: AspectRatioPreset;
  resolution: ResolutionPreset;
  quality: QualityPreset;
  antialias: boolean;
  maxPixelRatio: number;
}

export type CameraPresetName =
  | "closeup"
  | "medium"
  | "wide"
  | "over_shoulder"
  | "custom";

export type CameraEasing = "cut" | "easeInOut" | "linear";

export interface CameraShot {
  preset: CameraPresetName;
  targetCharacterId?: string;
  position?: Vec3;
  target?: Vec3;
  fov?: number;
}

export type ScreenFadeMode = "none" | "fade_black" | "fade_white" | "fade_in";

export type BgmPresetId =
  | "none"
  | "anime_chill"
  | "cyber_pulse"
  | "shrine_breeze"
  | "dramatic_tension";

export type SfxPresetId =
  | "chime"
  | "confirm"
  | "select"
  | "quest_complete"
  | "magic_sparkle"
  | "whoosh"
  | "footstep";

export interface SceneAudioConfig {
  bgmPreset: BgmPresetId;
  bgmAssetId?: string;
  bgmVolume: number;
  sfxVolume: number;
  voiceBlipEnabled: boolean;
  muted?: boolean;
}

export const DEFAULT_SCENE_AUDIO: SceneAudioConfig = {
  bgmPreset: "none",
  bgmVolume: 0.45,
  sfxVolume: 0.7,
  voiceBlipEnabled: true,
  muted: false
};

export interface CinematicStep {
  id: string;
  label: string;
  type: "animation" | "camera" | "effect" | "dialogue" | "wait" | "video";
  durationSec: number;
  parallel?: boolean;
  // animation fields
  characterId?: string;
  animation?: string;
  expression?: ExpressionPresetName;
  // camera fields
  camera?: CameraShot;
  easing?: CameraEasing;
  // effect fields
  lightPreset?: LightingPresetId;
  sceneParticles?: SceneParticlePreset;
  bloomStrength?: number;
  screenFade?: ScreenFadeMode;
  cameraShake?: number;
  // dialogue fields
  speaker?: string;
  text?: string;
  // video fields
  videoAssetId?: string;
  // audio fields
  sfx?: SfxPresetId;
  bgm?: BgmPresetId;
  audioAssetId?: string;
}

export interface CinematicChain {
  id: string;
  name: string;
  steps: CinematicStep[];
}

export type StagePresetId =
  | "cyber_plaza"
  | "shrine_garden"
  | "studio_cyclorama"
  | "minimal_grid";

export type GameVariableValue = string | number | boolean;

export type ConditionOp = "==" | "!=" | ">" | ">=" | "<" | "<=";

export interface ConditionExpr {
  variable: string;
  op: ConditionOp;
  value: GameVariableValue;
}

export interface VariableMutation {
  variable: string;
  op: "set" | "add" | "toggle";
  value: GameVariableValue;
}

export interface QuestObjective {
  id: string;
  label: string;
  completed: boolean;
  bindVariable?: string;
  bindOp?: ConditionOp;
  bindValue?: GameVariableValue;
}

export interface QuestDefinition {
  id: string;
  title: string;
  description: string;
  status: "locked" | "active" | "completed" | "failed";
  autoStart?: boolean;
  objectives: QuestObjective[];
  rewardVars?: VariableMutation[];
}

export type GameEventTrigger =
  | { type: "on_scene_start" }
  | { type: "on_variable_change"; variable: string }
  | { type: "on_proximity"; characterId: string; targetCharacterId?: string; point?: Vec3; radius: number }
  | { type: "on_dialogue_end"; dialogueId?: string }
  | { type: "on_quest_completed"; questId: string }
  | { type: "on_fsm_state"; characterId: string; stateId: string }
  | { type: "manual" };

export type ItemKind = "consumable" | "key" | "equipment" | "material";

export interface ItemDefinition {
  id: string;
  name: string;
  description: string;
  kind: ItemKind;
  icon?: string;
  stackable?: boolean;
  maxStack?: number;
  atkBonus?: number;
  defBonus?: number;
  statEffects?: VariableMutation[];
}

export interface BattleSkillDefinition {
  id: string;
  name: string;
  mpCost: number;
  power: number;
  kind: "damage" | "heal";
  description?: string;
}

export interface BattleEncounterDefinition {
  id: string;
  name: string;
  enemyCharacterId?: string;
  enemyName: string;
  enemyMaxHp: number;
  enemyAtk: number;
  enemyDef: number;
  canFlee?: boolean;
  rewardExp: number;
  rewardGold: number;
  rewardItemId?: string;
  rewardItemQty?: number;
  skills?: BattleSkillDefinition[];
  onVictoryActions?: GameAction[];
  onDefeatActions?: GameAction[];
}

export type SceneTriggerKind = "interact" | "enter";

export type PropStateMode = "default" | "open" | "activated" | "hidden";

export interface SceneTrigger {
  id: string;
  name: string;
  enabled: boolean;
  once?: boolean;
  kind: SceneTriggerKind;
  position: Vec3;
  radius: number;
  promptLabel?: string;
  color?: string;
  linkedPropId?: string;
  conditions?: ConditionExpr[];
  lockedMessage?: string;
  actions: GameAction[];
}

export type GameAction =
  | { type: "set_var"; variable: string; op: "set" | "add" | "toggle"; value: GameVariableValue }
  | { type: "give_item"; itemId: string; quantity?: number }
  | { type: "remove_item"; itemId: string; quantity?: number }
  | { type: "start_quest"; questId: string }
  | { type: "complete_objective"; questId: string; objectiveId: string }
  | { type: "complete_quest"; questId: string }
  | { type: "start_dialogue"; dialogueId: string; startNodeId?: string }
  | { type: "start_battle"; encounterId: string }
  | { type: "play_cinematic"; cinematicId: string }
  | { type: "set_light"; lightPreset: LightingPresetId }
  | { type: "set_particles"; sceneParticles: SceneParticlePreset }
  | { type: "set_anim"; characterId: string; animation: string; expression?: ExpressionPresetName }
  | { type: "set_fsm_state"; characterId: string; stateId: string }
  | { type: "play_sfx"; sfx: SfxPresetId }
  | { type: "set_bgm"; bgm: BgmPresetId }
  | { type: "set_prop_state"; propId: string; state: PropStateMode }
  | { type: "quick_save"; slotId?: string }
  | { type: "change_scene"; sceneId: string; fade?: ScreenFadeMode; startDialogueId?: string }
  | { type: "notify"; message: string };

export interface GameEventRule {
  id: string;
  name: string;
  enabled: boolean;
  once?: boolean;
  trigger: GameEventTrigger;
  conditions: ConditionExpr[];
  actions: GameAction[];
}

export type FsmPresetId =
  | "custom"
  | "friendly_npc"
  | "guard_patrol"
  | "companion_follow"
  | "stage_performer"
  | "neural_hybrid";

export type FsmBehaviorKind =
  | "idle"
  | "patrol"
  | "approach_player"
  | "flee_player"
  | "interact"
  | "emote"
  | "neural_decide";

export interface FsmState {
  id: string;
  name: string;
  behavior: FsmBehaviorKind;
  animation: string;
  expression: ExpressionPresetName;
  speed?: number;
  waypoints?: Vec3[];
  dialogueId?: string;
  neuralBehaviorId?: string;
}

export type FsmTransitionTrigger =
  | { type: "timer"; seconds: number }
  | { type: "player_distance"; op: "<" | ">"; distance: number }
  | { type: "variable"; condition: ConditionExpr }
  | { type: "neural_action"; actionIndex: number; minConfidence?: number };

export interface FsmTransition {
  id: string;
  fromStateId: string;
  toStateId: string;
  trigger: FsmTransitionTrigger;
}

export interface StateMachineDefinition {
  id: string;
  name: string;
  characterId: string;
  enabled: boolean;
  preset: FsmPresetId;
  initialStateId: string;
  states: FsmState[];
  transitions: FsmTransition[];
}

export type TinyMlpPresetId = "curious_companion" | "shy_npc" | "energetic_performer";

export interface TinyMlpWeights {
  inputSize: number;
  hiddenSize: number;
  outputSize: number;
  w1: number[][];
  b1: number[];
  w2: number[][];
  b2: number[];
}

export interface NeuralBehaviorConfig {
  id: string;
  name: string;
  characterId: string;
  enabled: boolean;
  backend: "builtin_mlp" | "onnx_asset";
  mlpPreset: TinyMlpPresetId;
  customWeights?: TinyMlpWeights;
  onnxAssetId?: string;
  inputName?: string;
  outputName?: string;
  inputSize: number;
  actionLabels: string[];
  decisionIntervalSec: number;
  temperature: number;
}

export interface DialogueChoice {
  id: string;
  label: string;
  targetNodeId?: string;
  targetCinematicId?: string;
  switchMode?: ControllerMode;
  condition?: ConditionExpr;
  setVars?: VariableMutation[];
}

export type DialogueNode =
  | {
      id: string;
      type: "say";
      speakerId?: string;
      speakerName: string;
      expression?: ExpressionPresetName;
      animation?: string;
      voiceAssetId?: string;
      cameraPreset?: CameraPresetName;
      text: string;
    }
  | {
      id: string;
      type: "choice";
      prompt?: string;
      choices: DialogueChoice[];
    }
  | {
      id: string;
      type: "camera";
      shot: CameraShot;
      durationSec: number;
      easing?: CameraEasing;
    }
  | {
      id: string;
      type: "anim";
      characterId: string;
      animation: string;
      expression?: ExpressionPresetName;
    }
  | {
      id: string;
      type: "effect";
      lightPreset?: LightingPresetId;
      sceneParticles?: SceneParticlePreset;
      screenFade?: ScreenFadeMode;
      cameraShake?: number;
    }
  | {
      id: string;
      type: "play_cinematic";
      cinematicId: string;
    }
  | {
      id: string;
      type: "switch_mode";
      mode: ControllerMode;
      characterId?: string;
    }
  | {
      id: string;
      type: "jump";
      targetNodeId: string;
    }
  | {
      id: string;
      type: "set_var";
      variable: string;
      op: "set" | "add" | "toggle";
      value: GameVariableValue;
    }
  | {
      id: string;
      type: "branch";
      condition: ConditionExpr;
      trueNodeId: string;
      falseNodeId?: string;
    }
  | {
      id: string;
      type: "quest";
      action: "start" | "complete_objective" | "complete";
      questId: string;
      objectiveId?: string;
    }
  | {
      id: string;
      type: "item";
      action: "give" | "remove";
      itemId: string;
      quantity?: number;
    }
  | {
      id: string;
      type: "audio";
      bgm?: BgmPresetId;
      sfx?: SfxPresetId;
      audioAssetId?: string;
    }
  | {
      id: string;
      type: "prop_state";
      propId: string;
      state: PropStateMode;
    }
  | {
      id: string;
      type: "battle";
      encounterId: string;
    }
  | {
      id: string;
      type: "scene";
      sceneId: string;
      fade?: ScreenFadeMode;
      startDialogueId?: string;
    };

export interface SaveSlotCharacterState {
  id: string;
  position: Vec3;
  rotationYDeg: number;
  animation: string;
  expression: ExpressionPresetName;
  controllerMode: ControllerMode;
}

export interface SaveSlotData {
  slotId: string;
  projectTitle: string;
  savedAt: string;
  sceneId: string;
  sceneName: string;
  dialogueId?: string;
  dialogueNodeIndex?: number;
  variables: Record<string, GameVariableValue>;
  quests: QuestDefinition[];
  inventory?: Record<string, number>;
  equippedItems?: string[];
  propStates?: Record<string, PropStateMode>;
  characterStates: SaveSlotCharacterState[];
}

export interface DialogueGraph {
  id: string;
  name: string;
  nodes: DialogueNode[];
}

export interface CameraBookmark {
  id: string;
  name: string;
  shot: CameraShot;
}

export type BuiltinScenePropId =
  | "chest"
  | "crystal"
  | "lantern"
  | "pillar"
  | "crate"
  | "table"
  | "portal"
  | "tree_sakura";

export type ScenePropKind = "builtin_prop" | "glb_asset";

export interface SceneProp {
  id: string;
  name: string;
  kind: ScenePropKind;
  visible: boolean;
  position: Vec3;
  rotationDeg: Vec3;
  scale: Vec3;
  builtinProp?: BuiltinScenePropId;
  assetId?: string;
  color?: string;
  solid?: boolean;
  colliderSize?: Vec3;
  initialState?: PropStateMode;
  shaderOverride?: ShaderOverrideConfig;
}

export interface SceneDefinition {
  id: string;
  name: string;
  stagePreset?: StagePresetId;
  autoOptimizeEnvironment?: boolean;
  environmentAssetId?: string;
  characters: CharacterInstance[];
  props?: SceneProp[];
  lighting: LightingConfig;
  postFx: PostFxConfig;
  sceneParticles: SceneParticlePreset;
  physics: PhysicsWorldConfig;
  triggers?: SceneTrigger[];
  audio?: SceneAudioConfig;
  initialCamera: CameraShot;
  cameraBookmarks?: CameraBookmark[];
  activeDialogueId: string;
}

export type ProjectGenre = "blank" | "vn_3d" | "rpg_3d";

export interface ProjectMeta {
  id?: string;
  genre?: ProjectGenre;
  title: string;
  author: string;
  version: string;
  description: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface VRMStageProject {
  schemaVersion: "1.0.0";
  meta: ProjectMeta;
  renderSettings: RenderSettings;
  assets: AssetEntry[];
  scenes: SceneDefinition[];
  activeSceneId: string;
  dialogues: DialogueGraph[];
  cinematics: CinematicChain[];
  // Phase 2 gameplay, state machines & small neural behavior systems
  variables?: Record<string, GameVariableValue>;
  quests?: QuestDefinition[];
  events?: GameEventRule[];
  items?: ItemDefinition[];
  startingInventory?: Record<string, number>;
  startingEquippedItems?: string[];
  battles?: BattleEncounterDefinition[];
  stateMachines?: StateMachineDefinition[];
  neuralBehaviors?: NeuralBehaviorConfig[];
  gameUi?: GameUiConfig;
}

export type GameUiThemePreset = "midnight_glass" | "sakura_vn" | "rpg_gold" | "cyber_neon";
export type GameDialogueLayout = "bottom" | "floating" | "cinematic";
export type GameTextSpeed = "slow" | "normal" | "fast" | "instant";

export interface GameUiConfig {
  themePreset: GameUiThemePreset;
  accentColor: string;
  dialogueLayout: GameDialogueLayout;
  dialogueOpacity: number;
  textSpeed: GameTextSpeed;
  titleSubtitle?: string;
  startButtonLabel?: string;
  titleCoverAssetId?: string;
  showTitleAuthor?: boolean;
}

export const DEFAULT_GAME_UI_CONFIG: GameUiConfig = {
  themePreset: "midnight_glass",
  accentColor: "#38bdf8",
  dialogueLayout: "bottom",
  dialogueOpacity: 0.86,
  textSpeed: "normal",
  titleSubtitle: "",
  startButtonLabel: "Iniciar Historia",
  showTitleAuthor: true
};

export const DEFAULT_SHADER_OVERRIDE: ShaderOverrideConfig = {
  preset: "original",
  color: "#60a5fa",
  secondaryColor: "#c084fc",
  intensity: 1.0,
  rimPower: 2.4,
  opacity: 0.9,
  speed: 1.5
};

export const DEFAULT_SPRING_PHYSICS: SpringPhysicsConfig = {
  enabled: false,
  stiffness: 14,
  damping: 4.5,
  gravityScale: 0.6,
  windScale: 0.8,
  maxAngleDeg: 35
};
