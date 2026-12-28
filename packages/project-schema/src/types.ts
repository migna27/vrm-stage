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

export type AssetKind = "vrm" | "glb" | "vrma" | "texture" | "video" | "shader";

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
}

export interface CinematicChain {
  id: string;
  name: string;
  steps: CinematicStep[];
}

export interface DialogueChoice {
  id: string;
  label: string;
  targetNodeId?: string;
  targetCinematicId?: string;
  switchMode?: ControllerMode;
}

export type DialogueNode =
  | {
      id: string;
      type: "say";
      speakerId?: string;
      speakerName: string;
      expression?: ExpressionPresetName;
      animation?: string;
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
    };

export interface DialogueGraph {
  id: string;
  name: string;
  nodes: DialogueNode[];
}

export interface SceneDefinition {
  id: string;
  name: string;
  environmentAssetId?: string;
  characters: CharacterInstance[];
  lighting: LightingConfig;
  postFx: PostFxConfig;
  sceneParticles: SceneParticlePreset;
  physics: PhysicsWorldConfig;
  initialCamera: CameraShot;
  activeDialogueId: string;
}

export interface ProjectMeta {
  title: string;
  author: string;
  version: string;
  description: string;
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
  // Reserved Phase 2 extension hooks (kept optional for forward compatibility)
  variables?: Record<string, string | number | boolean>;
  quests?: unknown[];
  stateMachines?: unknown[];
  neuralBehaviors?: unknown[];
}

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
