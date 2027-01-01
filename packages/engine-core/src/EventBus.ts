import type {
  BattleSkillDefinition,
  ControllerMode,
  DialogueChoice,
  ExpressionPresetName,
  GameVariableValue,
  QuestDefinition,
  ScreenFadeMode
} from "@vrmstage/project-schema";
import type { GizmoTarget, GizmoTransformCommit } from "./camera/TransformGizmo.js";

export type BattlePhase = "player_turn" | "enemy_turn" | "victory" | "defeat" | "fled";

export interface BattleStateSnapshot {
  active: boolean;
  encounterId: string;
  encounterName: string;
  phase: BattlePhase;
  turn: number;
  enemyName: string;
  enemyCharacterId?: string;
  enemyHp: number;
  enemyMaxHp: number;
  enemyAtk: number;
  enemyDef: number;
  playerHp: number;
  playerMaxHp: number;
  playerMp: number;
  playerAtk: number;
  playerDef: number;
  playerLevel: number;
  defending: boolean;
  canFlee: boolean;
  skills: BattleSkillDefinition[];
  log: string[];
  lastOutcome?: {
    result: "victory" | "defeat" | "fled";
    expGained: number;
    goldGained: number;
    leveledUp: boolean;
    newLevel?: number;
    itemName?: string;
    itemQty?: number;
  };
}

export interface DialogueDisplayState {
  active: boolean;
  speakerName: string;
  speakerId?: string;
  text: string;
  choices: DialogueChoice[];
  isCinematicLine?: boolean;
  hasVoiceClip?: boolean;
}

export interface EnvironmentStats {
  meshCount: number;
  triangleCount: number;
  dimensions: [number, number, number];
  optimized: boolean;
}

export interface GameNotification {
  id: string;
  message: string;
  kind: "info" | "quest" | "event" | "item";
}

export interface FsmStateChangeEvent {
  characterId: string;
  fsmId: string;
  stateId: string;
  stateName: string;
}

export interface NeuralTelemetryEvent {
  behaviorId: string;
  characterId: string;
  backend: "builtin_mlp" | "onnx_asset";
  inputs: number[];
  scores: number[];
  chosenIndex: number;
  chosenAction: string;
  inferenceMs: number;
}

export interface NearbyTriggerInfo {
  triggerId: string;
  name: string;
  promptLabel: string;
  distance: number;
  linkedPropId?: string;
  position?: [number, number, number];
  screenPos?: { x: number; y: number; visible: boolean };
  locked?: boolean;
  lockedMessage?: string;
}

export interface RenderStats {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

export interface EngineEventMap {
  fps: number;
  renderStats: RenderStats;
  dialogueState: DialogueDisplayState;
  screenFade: ScreenFadeMode;
  videoOverlay: { active: boolean; url?: string };
  cinematicProgress: {
    active: boolean;
    cinematicId?: string;
    stepIndex: number;
    totalSteps: number;
    stepLabel?: string;
    elapsedSec?: number;
    totalDuration?: number;
  };
  controllerModeChanged: { characterId: string; mode: ControllerMode };
  shaderError: { targetId: string; message: string };
  assetLoaded: { id: string; kind: string };
  error: { scope: string; message: string };
  // Phase 2 events
  variablesChanged: Record<string, GameVariableValue>;
  questsChanged: QuestDefinition[];
  inventoryChanged: Record<string, number>;
  equippedItemsChanged: string[];
  battleState: BattleStateSnapshot | null;
  nearbyTriggerChanged: NearbyTriggerInfo | null;
  gameNotification: GameNotification;
  fsmStateChanged: FsmStateChangeEvent;
  neuralTelemetry: NeuralTelemetryEvent;
  environmentStats: EnvironmentStats;
  // Phase 3 events
  transformCommitted: GizmoTransformCommit;
  objectPicked: GizmoTarget;
  // Phase 4 events
  activeSceneChanged: { sceneId: string; sceneName: string };
}

type Listener<T> = (payload: T) => void;

export class EngineEventBus {
  private listeners = new Map<keyof EngineEventMap, Set<Listener<unknown>>>();

  on<K extends keyof EngineEventMap>(event: K, listener: Listener<EngineEventMap[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener<unknown>);
    return () => {
      set?.delete(listener as Listener<unknown>);
    };
  }

  emit<K extends keyof EngineEventMap>(event: K, payload: EngineEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of set) {
      listener(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}

/**
 * Phase 2 interface for FSMs and Small Neural Network (ONNX / Tiny MLP) controllers.
 * Implementations hook directly into character actions without modifying the render loop.
 */
export interface BehaviorController {
  id: string;
  update(dt: number, context: BehaviorContext): void | Promise<void>;
}

export interface BehaviorContext {
  characterId: string;
  position: [number, number, number];
  moveTo: (target: [number, number, number]) => void;
  playAnimation: (clip: string) => void;
  setExpression: (expr: ExpressionPresetName) => void;
  deltaPosition?: (dx: number, dz: number) => void;
  lookAtPosition?: (target: [number, number, number]) => void;
  playerPosition?: [number, number, number];
  variables?: Record<string, GameVariableValue>;
  isNightLighting?: boolean;
  elapsedSec?: number;
  onStateChanged?: (evt: FsmStateChangeEvent) => void;
}
