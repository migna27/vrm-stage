import * as THREE from "three";
import type {
  AssetEntry,
  ExpressionPresetName,
  FsmState,
  FsmTransition,
  GameVariableValue,
  NeuralBehaviorConfig,
  StateMachineDefinition
} from "@vrmstage/project-schema";
import type {
  BehaviorContext,
  BehaviorController,
  FsmStateChangeEvent,
  NeuralTelemetryEvent
} from "../EventBus.js";
import type { IPhysicsWorld, CharacterPhysicsBody } from "../physics/PhysicsWorld.js";
import type { LoadedCharacterRuntime } from "../vrm/VrmCharacterManager.js";
import { evaluateCondition } from "../gameplay/QuestEventSystem.js";
import {
  buildSensoryInputVector,
  type NeuralBehaviorRuntime,
  type NeuralDecisionResult
} from "./NeuralBehaviorRuntime.js";

function facePoint(container: THREE.Object3D, tx: number, tz: number, dt: number): void {
  const dx = tx - container.position.x;
  const dz = tz - container.position.z;
  if (dx * dx + dz * dz < 0.0004) return;
  const targetYaw = Math.atan2(dx, dz);
  let diff = targetYaw - container.rotation.y;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  container.rotation.y += diff * (1 - Math.exp(-dt * 8));
}

function stepTowards(
  body: CharacterPhysicsBody,
  container: THREE.Object3D,
  tx: number,
  tz: number,
  speed: number,
  physics: IPhysicsWorld,
  dt: number
): number {
  body.position.copy(container.position);
  const dx = tx - body.position.x;
  const dz = tz - body.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 0.05) {
    body.velocity.x = (dx / dist) * speed;
    body.velocity.z = (dz / dist) * speed;
    facePoint(container, tx, tz, dt);
  } else {
    body.velocity.x = 0;
    body.velocity.z = 0;
  }
  physics.stepCharacter(body, dt);
  container.position.copy(body.position);
  return dist;
}

export interface FsmStepInput {
  dt: number;
  distanceToPlayer: number;
  variables: Record<string, GameVariableValue>;
  lastNeuralDecision?: NeuralDecisionResult | null;
}

/**
 * Pure FSM state transition evaluator implementing BehaviorController.
 */
export class FsmController implements BehaviorController {
  readonly id: string;
  definition: StateMachineDefinition;
  currentStateId: string;
  stateElapsedSec = 0;
  waypointIndex = 0;

  constructor(definition: StateMachineDefinition) {
    this.id = definition.id;
    this.definition = definition;
    this.currentStateId = definition.initialStateId;
  }

  getCurrentState(): FsmState | undefined {
    return (
      this.definition.states.find((s) => s.id === this.currentStateId) ??
      this.definition.states[0]
    );
  }

  setState(stateId: string, context?: BehaviorContext): boolean {
    const target = this.definition.states.find((s) => s.id === stateId);
    if (!target || target.id === this.currentStateId) return false;
    this.currentStateId = target.id;
    this.stateElapsedSec = 0;
    context?.onStateChanged?.({
      characterId: this.definition.characterId,
      fsmId: this.definition.id,
      stateId: target.id,
      stateName: target.name
    });
    return true;
  }

  evaluateTransitions(input: FsmStepInput): FsmTransition | null {
    for (const tr of this.definition.transitions) {
      if (tr.fromStateId !== "*" && tr.fromStateId !== this.currentStateId) continue;
      if (tr.toStateId === this.currentStateId) continue;

      const trig = tr.trigger;
      if (trig.type === "timer") {
        if (this.stateElapsedSec >= trig.seconds) return tr;
      } else if (trig.type === "player_distance") {
        const hit =
          trig.op === "<"
            ? input.distanceToPlayer < trig.distance
            : input.distanceToPlayer > trig.distance;
        if (hit) return tr;
      } else if (trig.type === "variable") {
        if (evaluateCondition(trig.condition, input.variables)) return tr;
      } else if (trig.type === "neural_action" && input.lastNeuralDecision) {
        const conf = input.lastNeuralDecision.scores[trig.actionIndex] ?? 0;
        const minConf = trig.minConfidence ?? 0;
        if (
          input.lastNeuralDecision.chosenIndex === trig.actionIndex &&
          conf >= minConf
        ) {
          return tr;
        }
      }
    }
    return null;
  }

  update(dt: number, context: BehaviorContext): void {
    this.stateElapsedSec += dt;
    const state = this.getCurrentState();
    if (!state) return;

    const pPos = context.playerPosition ?? [0, 0, 0];
    const dist = Math.hypot(context.position[0] - pPos[0], context.position[2] - pPos[2]);
    const tr = this.evaluateTransitions({
      dt,
      distanceToPlayer: dist,
      variables: context.variables ?? {}
    });
    if (tr) {
      this.setState(tr.toStateId, context);
      const nextState = this.getCurrentState();
      if (nextState) {
        context.playAnimation(nextState.animation);
        context.setExpression(nextState.expression);
      }
    }
  }
}

export interface AiManagerCallbacks {
  onFsmStateChanged: (evt: FsmStateChangeEvent) => void;
  onNeuralTelemetry: (evt: NeuralTelemetryEvent) => void;
  onApplyCharacterState?: (
    characterId: string,
    animation: string,
    expression: ExpressionPresetName
  ) => void;
}

/**
 * Orchestrates all active FSMs and small neural behavior networks in the scene.
 * Runs asynchronously without stalling the 60fps WebGL loop.
 */
export class AiBehaviorManager {
  private fsms = new Map<string, FsmController>();
  private bodies = new Map<string, CharacterPhysicsBody>();
  private nnTimers = new Map<string, number>();
  private nnInFlight = new Set<string>();
  private nnLastResult = new Map<string, NeuralDecisionResult>();
  private lastPlayerPos = new THREE.Vector3();
  private hasPlayerPos = false;
  private generation = 0;
  private neuralRuntime: NeuralBehaviorRuntime;
  private callbacks: AiManagerCallbacks;

  constructor(neuralRuntime: NeuralBehaviorRuntime, callbacks: AiManagerCallbacks) {
    this.neuralRuntime = neuralRuntime;
    this.callbacks = callbacks;
  }

  private applyCharacterState(
    rt: LoadedCharacterRuntime,
    animation: string,
    expression: ExpressionPresetName
  ): void {
    if (rt.config.animation === animation && rt.config.expression === expression) {
      return;
    }
    if (this.callbacks.onApplyCharacterState) {
      this.callbacks.onApplyCharacterState(rt.id, animation, expression);
    } else {
      rt.config.animation = animation;
      rt.config.expression = expression;
    }
  }

  syncDefinitions(definitions: StateMachineDefinition[]): void {
    const incoming = new Set(definitions.map((d) => d.id));
    for (const id of this.fsms.keys()) {
      if (!incoming.has(id)) {
        this.fsms.delete(id);
      }
    }
    for (const def of definitions) {
      const existing = this.fsms.get(def.id);
      if (!existing) {
        const ctrl = new FsmController(def);
        this.fsms.set(def.id, ctrl);
      } else {
        existing.definition = def;
        if (!def.states.some((s) => s.id === existing.currentStateId)) {
          existing.currentStateId = def.initialStateId;
          existing.stateElapsedSec = 0;
        }
      }
    }
  }

  forceState(characterId: string, stateId: string): void {
    for (const ctrl of this.fsms.values()) {
      if (ctrl.definition.characterId === characterId) {
        const changed = ctrl.setState(stateId, {
          characterId,
          position: [0, 0, 0],
          moveTo: () => {},
          playAnimation: () => {},
          setExpression: () => {},
          onStateChanged: this.callbacks.onFsmStateChanged
        });
        if (changed) {
          const st = ctrl.getCurrentState();
          if (st) {
            this.callbacks.onApplyCharacterState?.(characterId, st.animation, st.expression);
          }
        }
      }
    }
  }

  resetStates(): void {
    this.generation++;
    this.bodies.clear();
    this.hasPlayerPos = false;
    for (const ctrl of this.fsms.values()) {
      ctrl.currentStateId = ctrl.definition.initialStateId;
      ctrl.stateElapsedSec = 0;
      ctrl.waypointIndex = 0;
      const st = ctrl.getCurrentState();
      if (st) {
        this.callbacks.onFsmStateChanged({
          characterId: ctrl.definition.characterId,
          fsmId: ctrl.definition.id,
          stateId: st.id,
          stateName: st.name
        });
      }
    }
    this.nnTimers.clear();
    this.nnLastResult.clear();
  }

  private getBody(rt: LoadedCharacterRuntime): CharacterPhysicsBody {
    let body = this.bodies.get(rt.id);
    if (!body) {
      body = {
        position: rt.container.position.clone(),
        velocity: new THREE.Vector3(),
        grounded: true,
        radius: 0.35
      };
      this.bodies.set(rt.id, body);
    }
    return body;
  }

  private pollNeural(
    config: NeuralBehaviorConfig,
    inputs: number[],
    assets: AssetEntry[],
    dt: number
  ): NeuralDecisionResult | null {
    const remaining = (this.nnTimers.get(config.id) ?? 0) - dt;
    this.nnTimers.set(config.id, remaining);

    if (remaining <= 0 && !this.nnInFlight.has(config.id)) {
      const gen = this.generation;
      this.nnTimers.set(config.id, Math.max(0.2, config.decisionIntervalSec || 0.75));
      this.nnInFlight.add(config.id);
      this.neuralRuntime
        .evaluate(config, inputs, assets)
        .then((res) => {
          if (this.generation !== gen) return;
          this.nnLastResult.set(config.id, res);
          this.callbacks.onNeuralTelemetry(res);
        })
        .finally(() => {
          this.nnInFlight.delete(config.id);
        });
    }

    return this.nnLastResult.get(config.id) ?? null;
  }

  update(params: {
    dt: number;
    elapsedSec: number;
    characters: LoadedCharacterRuntime[];
    neuralConfigs: NeuralBehaviorConfig[];
    assets: AssetEntry[];
    variables: Record<string, GameVariableValue>;
    isNightLighting: boolean;
    physics: IPhysicsWorld;
  }): void {
    const {
      dt,
      elapsedSec,
      characters,
      neuralConfigs,
      assets,
      variables,
      isNightLighting,
      physics
    } = params;

    if (characters.length === 0) return;

    const playerChar =
      characters.find((c) => c.config.controllerMode === "third_person") ?? characters[0];
    const pPos = playerChar.container.position;
    let playerSpeed = 0;
    if (this.hasPlayerPos && dt > 0) {
      playerSpeed = pPos.distanceTo(this.lastPlayerPos) / dt;
    } else {
      this.hasPlayerPos = true;
    }
    this.lastPlayerPos.copy(pPos);

    const affinityRaw = variables.afinidad ?? variables.affinity ?? 0;
    const affinity = typeof affinityRaw === "number" ? affinityRaw : Number(affinityRaw) || 0;

    // 1. Update FSM controllers
    for (const ctrl of this.fsms.values()) {
      if (!ctrl.definition.enabled) continue;
      const rt = characters.find((c) => c.id === ctrl.definition.characterId);
      if (!rt || rt.config.controllerMode === "third_person") continue;

      const body = this.getBody(rt);
      const distToPlayer = Math.hypot(
        rt.container.position.x - pPos.x,
        rt.container.position.z - pPos.z
      );

      ctrl.stateElapsedSec += dt;
      const currentState = ctrl.getCurrentState();
      if (!currentState) continue;

      const linkedNn = currentState.neuralBehaviorId
        ? neuralConfigs.find((n) => n.id === currentState.neuralBehaviorId && n.enabled)
        : neuralConfigs.find((n) => n.characterId === rt.id && n.enabled);

      let nnResult: NeuralDecisionResult | null = null;
      if (linkedNn && currentState.behavior === "neural_decide") {
        const sensory = buildSensoryInputVector({
          distanceToPlayer: distToPlayer,
          playerSpeed,
          isNightLighting,
          elapsedSec,
          affinity
        });
        nnResult = this.pollNeural(linkedNn, sensory, assets, dt);
      }

      const tr = ctrl.evaluateTransitions({
        dt,
        distanceToPlayer: distToPlayer,
        variables,
        lastNeuralDecision: nnResult
      });
      if (tr) {
        ctrl.setState(tr.toStateId, {
          characterId: rt.id,
          position: [rt.container.position.x, rt.container.position.y, rt.container.position.z],
          moveTo: () => {},
          playAnimation: (anim) => {
            this.applyCharacterState(rt, anim, rt.config.expression);
          },
          setExpression: (expr) => {
            this.applyCharacterState(rt, rt.config.animation, expr);
          },
          onStateChanged: this.callbacks.onFsmStateChanged
        });
      }

      const activeState = ctrl.getCurrentState();
      if (!activeState) continue;
      const speed = activeState.speed ?? 1.7;

      switch (activeState.behavior) {
        case "patrol": {
          const pts =
            activeState.waypoints && activeState.waypoints.length > 0
              ? activeState.waypoints
              : [
                  [-2.0, 0, -1.0] as [number, number, number],
                  [2.0, 0, -1.0] as [number, number, number]
                ];
          const wp = pts[ctrl.waypointIndex % pts.length];
          const wpDist = stepTowards(body, rt.container, wp[0], wp[2], speed, physics, dt);
          if (wpDist < 0.25) {
            ctrl.waypointIndex = (ctrl.waypointIndex + 1) % pts.length;
          }
          this.applyCharacterState(rt, activeState.animation || "walk", activeState.expression);
          break;
        }
        case "approach_player": {
          if (distToPlayer > 1.35) {
            stepTowards(body, rt.container, pPos.x, pPos.z, speed, physics, dt);
            this.applyCharacterState(rt, activeState.animation || "walk", activeState.expression);
          } else {
            facePoint(rt.container, pPos.x, pPos.z, dt);
            this.applyCharacterState(rt, "idle", activeState.expression);
          }
          break;
        }
        case "flee_player": {
          const awayX = rt.container.position.x + (rt.container.position.x - pPos.x) * 2;
          const awayZ = rt.container.position.z + (rt.container.position.z - pPos.z) * 2;
          stepTowards(body, rt.container, awayX, awayZ, speed, physics, dt);
          this.applyCharacterState(rt, activeState.animation || "run", activeState.expression);
          break;
        }
        case "emote":
        case "interact": {
          facePoint(rt.container, pPos.x, pPos.z, dt);
          this.applyCharacterState(rt, activeState.animation, activeState.expression);
          break;
        }
        case "neural_decide": {
          const action = nnResult?.chosenAction ?? "idle";
          if (action === "approach") {
            if (distToPlayer > 1.35) {
              stepTowards(body, rt.container, pPos.x, pPos.z, speed, physics, dt);
              this.applyCharacterState(rt, "walk", "happy");
            } else {
              facePoint(rt.container, pPos.x, pPos.z, dt);
              this.applyCharacterState(rt, "talk", "happy");
            }
          } else if (action === "wave") {
            facePoint(rt.container, pPos.x, pPos.z, dt);
            this.applyCharacterState(rt, "wave", "happy");
          } else if (action === "flee") {
            const awayX = rt.container.position.x + (rt.container.position.x - pPos.x) * 2;
            const awayZ = rt.container.position.z + (rt.container.position.z - pPos.z) * 2;
            stepTowards(body, rt.container, awayX, awayZ, speed * 1.15, physics, dt);
            this.applyCharacterState(rt, "walk", "surprised");
          } else if (action === "dramatic_pose") {
            facePoint(rt.container, pPos.x, pPos.z, dt);
            this.applyCharacterState(rt, "dramatic_pose", "surprised");
          } else {
            facePoint(rt.container, pPos.x, pPos.z, dt);
            this.applyCharacterState(rt, "idle", "relaxed");
          }
          break;
        }
        case "idle":
        default: {
          this.applyCharacterState(rt, activeState.animation || "idle", activeState.expression);
          break;
        }
      }
    }

    // 2. Also stream telemetry for any enabled NeuralBehaviorConfig not already driven by an FSM neural_decide state
    for (const nn of neuralConfigs) {
      if (!nn.enabled) continue;
      const handledByFsm = Array.from(this.fsms.values()).some(
        (ctrl) =>
          ctrl.definition.enabled &&
          ctrl.definition.characterId === nn.characterId &&
          ctrl.getCurrentState()?.behavior === "neural_decide"
      );
      if (handledByFsm) continue;
      const rt = characters.find((c) => c.id === nn.characterId);
      if (!rt) continue;
      const dist = Math.hypot(rt.container.position.x - pPos.x, rt.container.position.z - pPos.z);
      const sensory = buildSensoryInputVector({
        distanceToPlayer: dist,
        playerSpeed,
        isNightLighting,
        elapsedSec,
        affinity
      });
      this.pollNeural(nn, sensory, assets, dt);
    }
  }
}
