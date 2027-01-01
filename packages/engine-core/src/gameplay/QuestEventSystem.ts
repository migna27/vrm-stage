import {
  interpolateGameText,
  type BgmPresetId,
  type ConditionExpr,
  type ExpressionPresetName,
  type GameAction,
  type GameEventRule,
  type GameVariableValue,
  type ItemDefinition,
  type LightingPresetId,
  type PropStateMode,
  type QuestDefinition,
  type SceneParticlePreset,
  type SceneTrigger,
  type ScreenFadeMode,
  type SfxPresetId,
  type VariableMutation,
  type VRMStageProject
} from "@vrmstage/project-schema";
import type { NearbyTriggerInfo } from "../EventBus.js";
import type { LoadedCharacterRuntime } from "../vrm/VrmCharacterManager.js";

export function evaluateCondition(
  expr: ConditionExpr,
  vars: Record<string, GameVariableValue>,
  inventory?: Record<string, number>
): boolean {
  const actual = expr.variable.startsWith("item:")
    ? (inventory?.[expr.variable.slice(5)] ?? 0)
    : vars[expr.variable];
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
  onInventoryChanged?: (inventory: Record<string, number>) => void;
  onEquippedChanged?: (equipped: string[]) => void;
  onNearbyTriggerChanged?: (nearby: NearbyTriggerInfo | null) => void;
  onNotify: (message: string, kind: "info" | "quest" | "event" | "item") => void;
  onStartDialogue: (dialogueId: string, startNodeId?: string) => void;
  onStartBattle?: (encounterId: string) => void;
  onPlayCinematic: (cinematicId: string) => void;
  onSetLight: (preset: LightingPresetId) => void;
  onSetParticles: (preset: SceneParticlePreset) => void;
  onSetAnim: (characterId: string, animation: string, expression?: ExpressionPresetName) => void;
  onSetFsmState: (characterId: string, stateId: string) => void;
  onPlaySfx?: (sfx: SfxPresetId) => void;
  onSetBgm?: (bgm: BgmPresetId) => void;
  onSetPropState?: (propId: string, state: PropStateMode) => void;
  onQuickSave?: (slotId: string) => void;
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
 * Runtime manager for variables, quests, RPG items/inventory, equipment, level-up, 3D scene triggers, and event rules.
 */
export class QuestEventSystem {
  private variables: Record<string, GameVariableValue> = {};
  private quests: QuestDefinition[] = [];
  private events: GameEventRule[] = [];
  private itemDefs: ItemDefinition[] = [];
  private inventory: Record<string, number> = {};
  private equippedItems = new Set<string>();
  private firedOnceIds = new Set<string>();
  private proximityInside = new Set<string>();
  private triggerInside = new Set<string>();
  private activeNearbyTrigger: NearbyTriggerInfo | null = null;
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

  getInventory(): Record<string, number> {
    return { ...this.inventory };
  }

  getItemDefinitions(): ItemDefinition[] {
    return this.itemDefs.map((item) => ({
      ...item,
      statEffects: item.statEffects ? item.statEffects.map((e) => ({ ...e })) : undefined
    }));
  }

  getEquippedItems(): string[] {
    return Array.from(this.equippedItems);
  }

  toggleEquipItem(itemId: string): boolean {
    if ((this.inventory[itemId] ?? 0) <= 0) return false;
    const def = this.itemDefs.find((i) => i.id === itemId);
    if (!def || def.kind !== "equipment") return false;
    if (this.equippedItems.has(itemId)) {
      this.equippedItems.delete(itemId);
      this.callbacks.onNotify(`Desequipado: ${def.name}`, "info");
    } else {
      this.equippedItems.add(itemId);
      this.callbacks.onNotify(`Equipado: ${def.name}`, "info");
    }
    this.callbacks.onPlaySfx?.("select");
    this.callbacks.onEquippedChanged?.(this.getEquippedItems());
    return true;
  }

  getEquipmentBonuses(): { atkBonus: number; defBonus: number } {
    let atkBonus = 0;
    let defBonus = 0;
    for (const id of this.equippedItems) {
      if ((this.inventory[id] ?? 0) <= 0) continue;
      const def = this.itemDefs.find((i) => i.id === id);
      if (!def) continue;
      atkBonus += Number(def.atkBonus ?? 0) || 0;
      defBonus += Number(def.defBonus ?? 0) || 0;
    }
    return { atkBonus, defBonus };
  }

  awardExpAndCheckLevelUp(expAmount: number): { leveledUp: boolean; newLevel: number } {
    let nivel = Math.max(1, Math.floor(Number(this.variables.nivel ?? 1)) || 1);
    let exp =
      Math.max(0, Number(this.variables.exp ?? 0) || 0) +
      Math.max(0, Math.floor(expAmount));
    let maxHp = Math.max(1, Number(this.variables.maxHp ?? 100) || 100);
    let hp = Number(this.variables.hp ?? maxHp);
    let mp = Number(this.variables.mp ?? 40);
    let atk = Number(this.variables.atk ?? 10 + (nivel - 1) * 3);
    let def = Number(this.variables.def ?? 4 + (nivel - 1) * 1);
    let leveledUp = false;

    while (exp >= nivel * 100) {
      exp -= nivel * 100;
      nivel += 1;
      maxHp += 15;
      hp = maxHp;
      mp += 10;
      atk += 3;
      def += 1;
      leveledUp = true;
    }

    this.variables = {
      ...this.variables,
      exp,
      nivel,
      maxHp,
      hp,
      mp,
      atk,
      def
    };
    this.callbacks.onVariablesChanged(this.getVariables());
    this.evaluateBoundObjectives();
    if (leveledUp) {
      this.callbacks.onPlaySfx?.("quest_complete");
      this.callbacks.onNotify(
        `¡Subiste al Nivel ${nivel}! (+15 MaxHP, +10 MP, +3 ATK)`,
        "quest"
      );
    }
    return { leveledUp, newLevel: nivel };
  }

  runActions(actions: GameAction[]): void {
    this.executeActions(actions);
  }

  getItemCount(itemId: string): number {
    return this.inventory[itemId] ?? 0;
  }

  getActiveNearbyTrigger(): NearbyTriggerInfo | null {
    return this.activeNearbyTrigger ? { ...this.activeNearbyTrigger } : null;
  }

  formatText(template: string): string {
    return interpolateGameText(template, this.variables, this.inventory);
  }

  private checkTriggerConditions(tr: SceneTrigger): boolean {
    return (tr.conditions ?? []).every((c) =>
      evaluateCondition(c, this.variables, this.inventory)
    );
  }

  exportState(): {
    variables: Record<string, GameVariableValue>;
    quests: QuestDefinition[];
    inventory: Record<string, number>;
    equippedItems: string[];
  } {
    return {
      variables: this.getVariables(),
      quests: this.getQuests(),
      inventory: this.getInventory(),
      equippedItems: this.getEquippedItems()
    };
  }

  importState(state: {
    variables: Record<string, GameVariableValue>;
    quests: QuestDefinition[];
    inventory?: Record<string, number>;
    equippedItems?: string[];
  }): void {
    this.initialized = true;
    this.variables = { ...(state.variables ?? {}) };
    this.quests = (state.quests ?? []).map(cloneQuest);
    this.inventory = {};
    for (const [id, qty] of Object.entries(state.inventory ?? {})) {
      if (Number.isFinite(qty) && qty > 0) {
        this.inventory[id] = Math.floor(qty);
      }
    }
    this.equippedItems = new Set(
      (state.equippedItems ?? []).filter((id) => (this.inventory[id] ?? 0) > 0)
    );
    this.callbacks.onVariablesChanged(this.getVariables());
    this.callbacks.onQuestsChanged(this.getQuests());
    this.callbacks.onInventoryChanged?.(this.getInventory());
    this.callbacks.onEquippedChanged?.(this.getEquippedItems());
  }

  syncDefinitions(project: VRMStageProject, forceReset = false): void {
    this.itemDefs = (project.items ?? []).map((item) => ({
      ...item,
      statEffects: item.statEffects ? item.statEffects.map((e) => ({ ...e })) : undefined
    }));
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
    this.callbacks.onInventoryChanged?.(this.getInventory());
    this.callbacks.onEquippedChanged?.(this.getEquippedItems());
  }

  resetRuntime(project: VRMStageProject): void {
    this.initialized = true;
    this.firedOnceIds.clear();
    this.proximityInside.clear();
    this.triggerInside.clear();
    this.activeNearbyTrigger = null;
    this.variables = { ...(project.variables ?? {}) };
    this.itemDefs = (project.items ?? []).map((item) => ({
      ...item,
      statEffects: item.statEffects ? item.statEffects.map((e) => ({ ...e })) : undefined
    }));
    this.inventory = {};
    for (const [id, qty] of Object.entries(project.startingInventory ?? {})) {
      if (Number.isFinite(qty) && qty > 0) {
        this.inventory[id] = Math.floor(qty);
      }
    }
    this.equippedItems.clear();
    for (const id of project.startingEquippedItems ?? []) {
      const def = this.itemDefs.find((i) => i.id === id);
      if (def?.kind === "equipment" && (this.inventory[id] ?? 0) > 0) {
        this.equippedItems.add(id);
      }
    }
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
    this.callbacks.onInventoryChanged?.(this.getInventory());
    this.callbacks.onEquippedChanged?.(this.getEquippedItems());
    this.callbacks.onNearbyTriggerChanged?.(null);

    for (const rule of this.events) {
      if (rule.trigger.type === "on_scene_start") {
        this.tryExecuteRule(rule);
      }
    }
  }

  checkCondition(expr: ConditionExpr): boolean {
    return evaluateCondition(expr, this.variables, this.inventory);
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

  giveItem(itemId: string, quantity = 1, notify = true): void {
    const qty = Math.max(1, Math.floor(quantity));
    const def = this.itemDefs.find((i) => i.id === itemId);
    const current = this.inventory[itemId] ?? 0;
    const isStackable = def?.stackable ?? true;
    const maxStack = def?.maxStack && def.maxStack > 0 ? def.maxStack : 99;
    const next = isStackable ? Math.min(maxStack, current + qty) : 1;
    this.inventory[itemId] = next;
    this.callbacks.onInventoryChanged?.(this.getInventory());
    if (notify) {
      this.callbacks.onNotify(`+${next - current || qty} ${def?.name ?? itemId}`, "item");
    }
    this.evaluateBoundObjectives();
  }

  removeItem(itemId: string, quantity = 1, notify = false): boolean {
    const qty = Math.max(1, Math.floor(quantity));
    const current = this.inventory[itemId] ?? 0;
    if (current < qty) return false;
    const next = current - qty;
    let unequipped = false;
    if (next <= 0) {
      delete this.inventory[itemId];
      if (this.equippedItems.delete(itemId)) {
        unequipped = true;
      }
    } else {
      this.inventory[itemId] = next;
    }
    this.callbacks.onInventoryChanged?.(this.getInventory());
    if (unequipped) {
      this.callbacks.onEquippedChanged?.(this.getEquippedItems());
    }
    if (notify) {
      const def = this.itemDefs.find((i) => i.id === itemId);
      this.callbacks.onNotify(`-${qty} ${def?.name ?? itemId}`, "item");
    }
    this.evaluateBoundObjectives();
    return true;
  }

  useItem(itemId: string): boolean {
    const current = this.inventory[itemId] ?? 0;
    if (current <= 0) return false;
    const def = this.itemDefs.find((i) => i.id === itemId);
    if (!def) return false;
    const hasEffects = Boolean(def.statEffects && def.statEffects.length > 0);
    if (def.kind !== "consumable" && !hasEffects) return false;

    for (const eff of def.statEffects ?? []) {
      this.mutateVariable(eff);
      if (eff.variable === "hp" && typeof this.variables.maxHp === "number") {
        const clamped = Math.min(this.variables.maxHp, Math.max(0, Number(this.variables.hp ?? 0)));
        if (clamped !== this.variables.hp) {
          this.variables.hp = clamped;
          this.callbacks.onVariablesChanged(this.getVariables());
        }
      }
    }

    if (def.kind === "consumable") {
      this.removeItem(itemId, 1, false);
    }

    this.callbacks.onPlaySfx?.("magic_sparkle");
    this.callbacks.onNotify(`Usado: ${def.name}`, "info");
    return true;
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

  updateSceneTriggers(
    triggers: SceneTrigger[],
    playerChar: LoadedCharacterRuntime | undefined,
    dialogueActive: boolean
  ): void {
    if (!playerChar) {
      if (this.activeNearbyTrigger !== null) {
        this.activeNearbyTrigger = null;
        this.callbacks.onNearbyTriggerChanged?.(null);
      }
      return;
    }

    const px = playerChar.container.position.x;
    const py = playerChar.container.position.y;
    const pz = playerChar.container.position.z;

    let closest: NearbyTriggerInfo | null = null;
    for (const tr of triggers) {
      if (!tr.enabled) continue;
      const dist = Math.hypot(px - tr.position[0], py - tr.position[1], pz - tr.position[2]);
      const inside = dist <= tr.radius;

      if (tr.kind === "enter") {
        const wasInside = this.triggerInside.has(tr.id);
        if (inside && !wasInside) {
          this.triggerInside.add(tr.id);
          if (!(tr.once && this.firedOnceIds.has(tr.id))) {
            if (!this.checkTriggerConditions(tr)) {
              const lockedMsg = tr.lockedMessage?.trim();
              if (lockedMsg) {
                this.callbacks.onPlaySfx?.("select");
                this.callbacks.onNotify(this.formatText(lockedMsg), "info");
              }
            } else {
              if (tr.once) this.firedOnceIds.add(tr.id);
              this.executeActions(tr.actions);
            }
          }
        } else if (!inside && wasInside) {
          this.triggerInside.delete(tr.id);
        }
      } else if (tr.kind === "interact") {
        if (
          !dialogueActive &&
          inside &&
          !(tr.once && this.firedOnceIds.has(tr.id)) &&
          (!closest || dist < closest.distance)
        ) {
          const unlocked = this.checkTriggerConditions(tr);
          closest = {
            triggerId: tr.id,
            name: tr.name,
            promptLabel: this.formatText(tr.promptLabel?.trim() || tr.name),
            distance: Number(dist.toFixed(2)),
            linkedPropId: tr.linkedPropId,
            position: [tr.position[0], tr.position[1], tr.position[2]],
            locked: !unlocked,
            lockedMessage: !unlocked
              ? this.formatText(
                  tr.lockedMessage?.trim() || "Bloqueado: no cumples los requisitos."
                )
              : undefined
          };
        }
      }
    }

    const prev = this.activeNearbyTrigger;
    const changed =
      prev?.triggerId !== closest?.triggerId ||
      prev?.promptLabel !== closest?.promptLabel ||
      prev?.name !== closest?.name ||
      prev?.linkedPropId !== closest?.linkedPropId ||
      prev?.locked !== closest?.locked ||
      prev?.lockedMessage !== closest?.lockedMessage;
    this.activeNearbyTrigger = closest;
    if (changed) {
      this.callbacks.onNearbyTriggerChanged?.(closest ? { ...closest } : null);
    }
  }

  interactWithNearbyTrigger(triggers: SceneTrigger[]): boolean {
    if (!this.activeNearbyTrigger) return false;
    const tr = triggers.find((item) => item.id === this.activeNearbyTrigger?.triggerId);
    if (!tr || !tr.enabled) return false;
    if (tr.once && this.firedOnceIds.has(tr.id)) return false;

    if (!this.checkTriggerConditions(tr)) {
      this.callbacks.onPlaySfx?.("select");
      this.callbacks.onNotify(
        this.formatText(tr.lockedMessage?.trim() || "Bloqueado: no cumples los requisitos."),
        "info"
      );
      return true;
    }

    if (tr.once) {
      this.firedOnceIds.add(tr.id);
      this.activeNearbyTrigger = null;
      this.callbacks.onNearbyTriggerChanged?.(null);
    }

    this.callbacks.onPlaySfx?.("confirm");
    this.executeActions(tr.actions);
    return true;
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
            this.variables,
            this.inventory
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
    const allPass = rule.conditions.every((c) =>
      evaluateCondition(c, this.variables, this.inventory)
    );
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
        case "give_item":
          this.giveItem(action.itemId, action.quantity ?? 1, true);
          break;
        case "remove_item":
          this.removeItem(action.itemId, action.quantity ?? 1, true);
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
        case "start_battle":
          this.callbacks.onStartBattle?.(action.encounterId);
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
        case "set_prop_state":
          this.callbacks.onSetPropState?.(action.propId, action.state);
          break;
        case "quick_save":
          this.callbacks.onQuickSave?.(action.slotId || "slot_1");
          break;
        case "change_scene":
          this.callbacks.onChangeScene?.(action.sceneId, action.fade, action.startDialogueId);
          break;
        case "notify":
          this.callbacks.onNotify(this.formatText(action.message), "event");
          break;
      }
    }
  }
}
