import type {
  BgmPresetId,
  ConditionExpr,
  ExpressionPresetName,
  GameAction,
  GameEventRule,
  GameVariableValue,
  LightingPresetId,
  QuestDefinition,
  SceneParticlePreset,
  ScreenFadeMode,
  SfxPresetId,
  VariableMutation,
  VRMStageProject
} from "@vrmstage/project-schema";
import type { LoadedCharacterRuntime } from "../vrm/VrmCharacterManager.js";

export function evaluateCondition(
  expr: ConditionExpr,
  vars: Record<string, GameVariableValue>
): boolean {
  const actual = vars[expr.variable];
  const expected = expr.value;
  switch (expr.op) {
    case "==":
      return actual === expected;
    case "!=":
      return actual !== expected;
    case ">":
      return Number(actual ?? 0) > Number(expected);
    case ">=":
      return Number(actual ?? 0) >= Number(expected);
    case "<":
      return Number(actual ?? 0) < Number(expected);
    case "<=":
      return Number(actual ?? 0) <= Number(expected);
    default:
      return false;
  }
}

export function applyVariableMutation(
  vars: Record<string, GameVariableValue>,
  mut: VariableMutation
): Record<string, GameVariableValue> {
  const next = { ...vars };
  const current = next[mut.variable];
  if (mut.op === "add") {
    const base = typeof current === "number" ? current : Number(current ?? 0);
    const delta = typeof mut.value === "number" ? mut.value : Number(mut.value ?? 0);
    next[mut.variable] = (Number.isFinite(base) ? base : 0) + (Number.isFinite(delta) ? delta : 0);
  } else if (mut.op === "toggle") {
    next[mut.variable] = !Boolean(current);
  } else {
    next[mut.variable] = mut.value;
  }
  return next;
}

export interface QuestEventCallbacks {
  onVariablesChanged: (vars: Record<string, GameVariableValue>) => void;
  onQuestsChanged: (quests: QuestDefinition[]) => void;
  onNotify: (message: string, kind: "info" | "quest" | "event") => void;
  onStartDialogue: (dialogueId: string, startNodeId?: string) => void;
  onPlayCinematic: (cinematicId: string) => void;
  onSetLight: (preset: LightingPresetId) => void;
  onSetParticles: (preset: SceneParticlePreset) => void;
  onSetAnim: (characterId: string, animation: string, expression?: ExpressionPresetName) => void;
  onSetFsmState: (characterId: string, stateId: string) => void;
  onPlaySfx?: (sfx: SfxPresetId) => void;
  onSetBgm?: (bgm: BgmPresetId) => void;
  onChangeScene?: (sceneId: string, fade?: ScreenFadeMode, startDialogueId?: string) => void;
  onQuestCompleted?: (questId: string) => void;
}

function cloneQuest(q: QuestDefinition): QuestDefinition {
  return {
    ...q,
    objectives: q.objectives.map((o) => ({ ...o })),
    rewardVars: q.rewardVars ? q.rewardVars.map((r) => ({ ...r })) : undefined
  };
}

/**
 * Runtime manager for Phase 2 variables, quests, objectives, and conditional event rules.
 */
export class QuestEventSystem {
  private variables: Record<string, GameVariableValue> = {};
  private quests: QuestDefinition[] = [];
  private events: GameEventRule[] = [];
  private firedOnceIds = new Set<string>();
  private proximityInside = new Set<string>();
  private callbacks: QuestEventCallbacks;
  private initialized = false;

  constructor(callbacks: QuestEventCallbacks) {
    this.callbacks = callbacks;
  }

  getVariables(): Record<string, GameVariableValue> {
    return { ...this.variables };
  }

  getQuests(): QuestDefinition[] {
    return this.quests.map(cloneQuest);
  }

  exportState(): { variables: Record<string, GameVariableValue>; quests: QuestDefinition[] } {
    return {
      variables: this.getVariables(),
      quests: this.getQuests()
    };
  }

  importState(state: { variables: Record<string, GameVariableValue>; quests: QuestDefinition[] }): void {
    this.initialized = true;
    this.variables = { ...(state.variables ?? {}) };
    this.quests = (state.quests ?? []).map(cloneQuest);
    this.callbacks.onVariablesChanged(this.getVariables());
    this.callbacks.onQuestsChanged(this.getQuests());
  }

  syncDefinitions(project: VRMStageProject, forceReset = false): void {
    this.events = (project.events ?? []).map((e) => ({
      ...e,
      trigger: { ...e.trigger },
      conditions: e.conditions.map((c) => ({ ...c })),
      actions: e.actions.map((a) => ({ ...a }))
    }));

    if (!this.initialized || forceReset) {
      this.resetRuntime(project);
      return;
    }

    // Merge new variables and quests without wiping active playtest progress
    for (const [k, v] of Object.entries(project.variables ?? {})) {
      if (!(k in this.variables)) {
        this.variables[k] = v;
      }
    }

    const incomingQuestIds = new Set((project.quests ?? []).map((q) => q.id));
    this.quests = this.quests.filter((q) => incomingQuestIds.has(q.id));
    for (const q of project.quests ?? []) {
      const existing = this.quests.find((item) => item.id === q.id);
      if (!existing) {
        this.quests.push(cloneQuest(q));
      } else {
        existing.title = q.title;
        existing.description = q.description;
        existing.autoStart = q.autoStart;
        existing.rewardVars = q.rewardVars;
        // Preserve completion status for matching objectives
        const oldObjs = new Map(existing.objectives.map((o) => [o.id, o]));
        existing.objectives = q.objectives.map((o) => ({
          ...o,
          completed: oldObjs.get(o.id)?.completed ?? o.completed
        }));
      }
    }
    this.evaluateBoundObjectives();
    this.callbacks.onVariablesChanged(this.getVariables());
    this.callbacks.onQuestsChanged(this.getQuests());
  }

  resetRuntime(project: VRMStageProject): void {
    this.initialized = true;
    this.firedOnceIds.clear();
    this.proximityInside.clear();
    this.variables = { ...(project.variables ?? {}) };
    this.quests = (project.quests ?? []).map((q) => {
      const cloned = cloneQuest(q);
      if (cloned.autoStart && cloned.status === "locked") {
        cloned.status = "active";
      }
      return cloned;
    });
    this.events = (project.events ?? []).map((e) => ({
      ...e,
      trigger: { ...e.trigger },
      conditions: e.conditions.map((c) => ({ ...c })),
      actions: e.actions.map((a) => ({ ...a }))
    }));

    this.evaluateBoundObjectives();
    this.callbacks.onVariablesChanged(this.getVariables());
    this.callbacks.onQuestsChanged(this.getQuests());

    for (const rule of this.events) {
      if (rule.trigger.type === "on_scene_start") {
        this.tryExecuteRule(rule);
      }
    }
  }

  checkCondition(expr: ConditionExpr): boolean {
    return evaluateCondition(expr, this.variables);
  }

  mutateVariable(mut: VariableMutation): void {
    const prev = this.variables[mut.variable];
    this.variables = applyVariableMutation(this.variables, mut);
    const next = this.variables[mut.variable];
    this.callbacks.onVariablesChanged(this.getVariables());

    if (prev !== next) {
      this.evaluateBoundObjectives();
      for (const rule of this.events) {
        if (rule.trigger.type === "on_variable_change" && rule.trigger.variable === mut.variable) {
          this.tryExecuteRule(rule);
        }
      }
    }
  }

  startQuest(questId: string): void {
    const quest = this.quests.find((q) => q.id === questId);
    if (!quest || quest.status === "active" || quest.status === "completed") return;
    quest.status = "active";
    this.callbacks.onNotify(`Nueva misión: ${quest.title}`, "quest");
    this.evaluateBoundObjectives();
    this.callbacks.onQuestsChanged(this.getQuests());
  }

  completeObjective(questId: string, objectiveId: string): void {
    const quest = this.quests.find((q) => q.id === questId);
    if (!quest || quest.status === "completed") return;
    if (quest.status === "locked") {
      quest.status = "active";
    }
    const obj = quest.objectives.find((o) => o.id === objectiveId);
    if (!obj || obj.completed) return;
    obj.completed = true;
    this.callbacks.onNotify(`Objetivo completado: ${obj.label}`, "quest");
    this.checkQuestCompletion(quest);
    this.callbacks.onQuestsChanged(this.getQuests());
  }

  completeQuest(questId: string): void {
    const quest = this.quests.find((q) => q.id === questId);
    if (!quest || quest.status === "completed") return;
    for (const obj of quest.objectives) {
      obj.completed = true;
    }
    this.checkQuestCompletion(quest);
    this.callbacks.onQuestsChanged(this.getQuests());
  }

  onDialogueEnd(dialogueId?: string): void {
    for (const rule of this.events) {
      if (
        rule.trigger.type === "on_dialogue_end" &&
        (!rule.trigger.dialogueId || rule.trigger.dialogueId === dialogueId)
      ) {
        this.tryExecuteRule(rule);
      }
    }
  }

  onFsmStateEntered(characterId: string, stateId: string): void {
    for (const rule of this.events) {
      if (
        rule.trigger.type === "on_fsm_state" &&
        rule.trigger.characterId === characterId &&
        rule.trigger.stateId === stateId
      ) {
        this.tryExecuteRule(rule);
      }
    }
  }

  triggerEventById(eventId: string): boolean {
    const rule = this.events.find((e) => e.id === eventId);
    if (!rule) return false;
    this.executeActions(rule.actions);
    return true;
  }

  updateProximity(characters: LoadedCharacterRuntime[]): void {
    for (const rule of this.events) {
      if (!rule.enabled || rule.trigger.type !== "on_proximity") continue;
      if (rule.once && this.firedOnceIds.has(rule.id)) continue;

      const trig = rule.trigger;
      const actor = characters.find((c) => c.id === trig.characterId);
      if (!actor) continue;

      let tx = 0;
      let ty = 0;
      let tz = 0;
      if (trig.targetCharacterId) {
        const target = characters.find((c) => c.id === trig.targetCharacterId);
        if (!target) continue;
        tx = target.container.position.x;
        ty = target.container.position.y;
        tz = target.container.position.z;
      } else if (trig.point) {
        [tx, ty, tz] = trig.point;
      }

      const dx = actor.container.position.x - tx;
      const dy = actor.container.position.y - ty;
      const dz = actor.container.position.z - tz;
      const dist = Math.hypot(dx, dy, dz);
      const isInside = dist <= trig.radius;
      const wasInside = this.proximityInside.has(rule.id);

      if (isInside && !wasInside) {
        this.proximityInside.add(rule.id);
        this.tryExecuteRule(rule);
      } else if (!isInside && wasInside) {
        this.proximityInside.delete(rule.id);
      }
    }
  }

  private evaluateBoundObjectives(): void {
    let anyChanged = false;
    for (const quest of this.quests) {
      if (quest.status !== "active") continue;
      for (const obj of quest.objectives) {
        if (obj.completed || !obj.bindVariable || !obj.bindOp || obj.bindValue === undefined) {
          continue;
        }
        if (
          evaluateCondition(
            { variable: obj.bindVariable, op: obj.bindOp, value: obj.bindValue },
            this.variables
          )
        ) {
          obj.completed = true;
          anyChanged = true;
          this.callbacks.onNotify(`Objetivo completado: ${obj.label}`, "quest");
        }
      }
      this.checkQuestCompletion(quest);
    }
    if (anyChanged) {
      this.callbacks.onQuestsChanged(this.getQuests());
    }
  }

  private checkQuestCompletion(quest: QuestDefinition): void {
    if (quest.status === "completed") return;
    if (quest.objectives.length === 0 || !quest.objectives.every((o) => o.completed)) return;

    quest.status = "completed";
    this.callbacks.onNotify(`¡Misión completada: ${quest.title}!`, "quest");
    this.callbacks.onQuestCompleted?.(quest.id);

    if (quest.rewardVars) {
      for (const mut of quest.rewardVars) {
        this.mutateVariable(mut);
      }
    }

    for (const rule of this.events) {
      if (rule.trigger.type === "on_quest_completed" && rule.trigger.questId === quest.id) {
        this.tryExecuteRule(rule);
      }
    }
  }

  private tryExecuteRule(rule: GameEventRule): void {
    if (!rule.enabled) return;
    if (rule.once && this.firedOnceIds.has(rule.id)) return;
    const allPass = rule.conditions.every((c) => evaluateCondition(c, this.variables));
    if (!allPass) return;

    if (rule.once) {
      this.firedOnceIds.add(rule.id);
    }
    this.executeActions(rule.actions);
  }

  private executeActions(actions: GameAction[]): void {
    for (const action of actions) {
      switch (action.type) {
        case "set_var":
          this.mutateVariable({
            variable: action.variable,
            op: action.op,
            value: action.value
          });
          break;
        case "start_quest":
          this.startQuest(action.questId);
          break;
        case "complete_objective":
          this.completeObjective(action.questId, action.objectiveId);
          break;
        case "complete_quest":
          this.completeQuest(action.questId);
          break;
        case "start_dialogue":
          this.callbacks.onStartDialogue(action.dialogueId, action.startNodeId);
          break;
        case "play_cinematic":
          this.callbacks.onPlayCinematic(action.cinematicId);
          break;
        case "set_light":
          this.callbacks.onSetLight(action.lightPreset);
          break;
        case "set_particles":
          this.callbacks.onSetParticles(action.sceneParticles);
          break;
        case "set_anim":
          this.callbacks.onSetAnim(action.characterId, action.animation, action.expression);
          break;
        case "set_fsm_state":
          this.callbacks.onSetFsmState(action.characterId, action.stateId);
          break;
        case "play_sfx":
          this.callbacks.onPlaySfx?.(action.sfx);
          break;
        case "set_bgm":
          this.callbacks.onSetBgm?.(action.bgm);
          break;
        case "change_scene":
          this.callbacks.onChangeScene?.(action.sceneId, action.fade, action.startDialogueId);
          break;
        case "notify":
          this.callbacks.onNotify(action.message, "event");
          break;
      }
    }
  }
}
