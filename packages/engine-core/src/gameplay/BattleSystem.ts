import {
  DEFAULT_PLAYER_SKILLS,
  type BattleEncounterDefinition,
  type ExpressionPresetName,
  type GameAction,
  type SfxPresetId
} from "@vrmstage/project-schema";
import type { BattleStateSnapshot } from "../EventBus.js";
import type { QuestEventSystem } from "./QuestEventSystem.js";

export interface BattleSystemCallbacks {
  onStateChanged: (state: BattleStateSnapshot | null) => void;
  onPlaySfx?: (sfx: SfxPresetId) => void;
  onCameraShake?: (intensity: number) => void;
  onFocusEnemy?: (characterId?: string) => void;
  onCharacterAnim?: (
    characterId: string,
    animation: string,
    expression?: ExpressionPresetName
  ) => void;
  onRunActions?: (actions: GameAction[]) => void;
  onBattleFinished?: (result: "victory" | "defeat" | "fled") => void;
}

function cloneSnapshot(s: BattleStateSnapshot): BattleStateSnapshot {
  return {
    ...s,
    skills: s.skills.map((sk) => ({ ...sk })),
    log: [...s.log],
    lastOutcome: s.lastOutcome ? { ...s.lastOutcome } : undefined
  };
}

/**
 * Synchronous, deterministic turn-based RPG battle runtime.
 */
export class BattleSystem {
  private callbacks: BattleSystemCallbacks;
  private rng: () => number;
  private encounter: BattleEncounterDefinition | null = null;
  private questEvents: QuestEventSystem | null = null;
  private playerCharacterId: string | undefined = undefined;
  private state: BattleStateSnapshot | null = null;

  constructor(callbacks: BattleSystemCallbacks, rng: () => number = Math.random) {
    this.callbacks = callbacks;
    this.rng = rng;
  }

  isActive(): boolean {
    return Boolean(this.state?.active);
  }

  getState(): BattleStateSnapshot | null {
    return this.state ? cloneSnapshot(this.state) : null;
  }

  private emit(): void {
    this.callbacks.onStateChanged(this.state ? cloneSnapshot(this.state) : null);
  }

  private pushLog(message: string): void {
    if (!this.state) return;
    this.state.log = [...this.state.log.slice(-7), message];
  }

  private readPlayerStats(qe: QuestEventSystem) {
    const vars = qe.getVariables();
    const playerLevel = Math.max(1, Math.floor(Number(vars.nivel ?? 1)) || 1);
    const playerMaxHp = Math.max(1, Math.round(Number(vars.maxHp ?? 100) || 100));
    const rawHp = vars.hp !== undefined ? Math.round(Number(vars.hp)) : playerMaxHp;
    const playerHp = Number.isFinite(rawHp) ? Math.max(0, Math.min(playerMaxHp, rawHp)) : playerMaxHp;
    const rawMp = vars.mp !== undefined ? Math.round(Number(vars.mp)) : 40;
    const playerMp = Number.isFinite(rawMp) ? Math.max(0, rawMp) : 40;
    const baseAtk =
      vars.atk !== undefined ? Number(vars.atk) : 10 + (playerLevel - 1) * 3;
    const baseDef =
      vars.def !== undefined ? Number(vars.def) : 4 + (playerLevel - 1) * 1;
    const equip = qe.getEquipmentBonuses();
    return {
      playerLevel,
      playerMaxHp,
      playerHp,
      playerMp,
      playerAtk: Math.max(1, Math.round((Number.isFinite(baseAtk) ? baseAtk : 10) + equip.atkBonus)),
      playerDef: Math.max(0, Math.round((Number.isFinite(baseDef) ? baseDef : 4) + equip.defBonus))
    };
  }

  private syncStatsFromQuestEvents(): void {
    if (!this.state || !this.questEvents) return;
    const stats = this.readPlayerStats(this.questEvents);
    this.state.playerLevel = stats.playerLevel;
    this.state.playerMaxHp = stats.playerMaxHp;
    this.state.playerHp = stats.playerHp;
    this.state.playerMp = stats.playerMp;
    this.state.playerAtk = stats.playerAtk;
    this.state.playerDef = stats.playerDef;
  }

  private rollJitter(): number {
    return Math.floor(this.rng() * 5) - 2;
  }

  start(
    encounter: BattleEncounterDefinition,
    questEvents: QuestEventSystem,
    playerCharacterId?: string
  ): BattleStateSnapshot {
    this.encounter = encounter;
    this.questEvents = questEvents;
    this.playerCharacterId = playerCharacterId;

    const vars = questEvents.getVariables();
    if (vars.maxHp === undefined) {
      questEvents.mutateVariable({ variable: "maxHp", op: "set", value: 100 });
    }
    if (vars.hp === undefined || Number(vars.hp) <= 0) {
      const nextMax = Math.max(1, Math.round(Number(questEvents.getVariables().maxHp ?? 100) || 100));
      questEvents.mutateVariable({ variable: "hp", op: "set", value: nextMax });
    }
    if (vars.mp === undefined) {
      questEvents.mutateVariable({ variable: "mp", op: "set", value: 40 });
    }

    const stats = this.readPlayerStats(questEvents);
    const enemyMaxHp = Math.max(1, Math.round(encounter.enemyMaxHp || 50));

    this.state = {
      active: true,
      encounterId: encounter.id,
      encounterName: encounter.name,
      phase: "player_turn",
      turn: 1,
      enemyName: encounter.enemyName,
      enemyCharacterId: encounter.enemyCharacterId,
      enemyHp: enemyMaxHp,
      enemyMaxHp,
      enemyAtk: Math.max(1, Math.round(encounter.enemyAtk || 8)),
      enemyDef: Math.max(0, Math.round(encounter.enemyDef || 0)),
      ...stats,
      defending: false,
      canFlee: encounter.canFlee ?? true,
      skills:
        encounter.skills && encounter.skills.length > 0
          ? encounter.skills.map((s) => ({ ...s }))
          : DEFAULT_PLAYER_SKILLS.map((s) => ({ ...s })),
      log: [`¡Combate contra ${encounter.enemyName}!`]
    };

    this.callbacks.onFocusEnemy?.(encounter.enemyCharacterId);
    this.callbacks.onPlaySfx?.("whoosh");
    this.emit();
    return cloneSnapshot(this.state);
  }

  private resolveVictory(): void {
    if (!this.state || !this.encounter || !this.questEvents) return;
    const enc = this.encounter;
    const qe = this.questEvents;

    this.state.phase = "victory";
    this.state.defending = false;

    const goldGained = Math.max(0, Math.round(enc.rewardGold || 0));
    if (goldGained > 0) {
      qe.mutateVariable({ variable: "oro", op: "add", value: goldGained });
    }

    let itemName: string | undefined;
    let itemQty: number | undefined;
    if (enc.rewardItemId) {
      const qty = Math.max(1, Math.floor(enc.rewardItemQty ?? 1));
      const def = qe.getItemDefinitions().find((i) => i.id === enc.rewardItemId);
      qe.giveItem(enc.rewardItemId, qty, true);
      itemName = def?.name ?? enc.rewardItemId;
      itemQty = qty;
    }

    const expGained = Math.max(0, Math.round(enc.rewardExp || 0));
    const levelRes = qe.awardExpAndCheckLevelUp(expGained);
    this.syncStatsFromQuestEvents();

    this.state.lastOutcome = {
      result: "victory",
      expGained,
      goldGained,
      leveledUp: levelRes.leveledUp,
      newLevel: levelRes.leveledUp ? levelRes.newLevel : undefined,
      itemName,
      itemQty
    };
    this.pushLog(`¡Victoria sobre ${enc.enemyName}! +${expGained} EXP, +${goldGained} Oro.`);
    if (levelRes.leveledUp) {
      this.pushLog(`¡Subiste al Nivel ${levelRes.newLevel}!`);
    }

    this.callbacks.onPlaySfx?.("quest_complete");
    if (this.playerCharacterId) {
      this.callbacks.onCharacterAnim?.(this.playerCharacterId, "happy_jump", "happy");
    }
    if (enc.enemyCharacterId) {
      this.callbacks.onCharacterAnim?.(enc.enemyCharacterId, "idle", "sad");
    }
    this.emit();
  }

  private resolveEnemyTurn(): void {
    if (!this.state || !this.encounter || !this.questEvents) return;
    const raw = Math.max(
      1,
      Math.round(this.state.enemyAtk - this.state.playerDef * 0.45 + this.rollJitter())
    );
    const dmg = this.state.defending ? Math.max(1, Math.floor(raw * 0.5)) : raw;
    const nextHp = Math.max(0, this.state.playerHp - dmg);
    this.state.playerHp = nextHp;
    this.questEvents.mutateVariable({ variable: "hp", op: "set", value: nextHp });
    this.state.defending = false;

    this.callbacks.onPlaySfx?.("whoosh");
    this.callbacks.onCameraShake?.(0.22);
    if (this.encounter.enemyCharacterId) {
      this.callbacks.onCharacterAnim?.(
        this.encounter.enemyCharacterId,
        "dramatic_pose",
        "angry"
      );
    }
    this.pushLog(`${this.state.enemyName} ataca y causa ${dmg} de daño.`);

    if (nextHp <= 0) {
      this.state.phase = "defeat";
      this.state.lastOutcome = {
        result: "defeat",
        expGained: 0,
        goldGained: 0,
        leveledUp: false
      };
      this.pushLog("Has sido derrotado...");
      if (this.playerCharacterId) {
        this.callbacks.onCharacterAnim?.(this.playerCharacterId, "idle", "sad");
      }
      this.emit();
      return;
    }

    this.state.turn += 1;
    this.state.phase = "player_turn";
    this.emit();
  }

  playerAttack(): BattleStateSnapshot | null {
    if (!this.state || this.state.phase !== "player_turn" || !this.questEvents) {
      return this.getState();
    }
    this.syncStatsFromQuestEvents();
    const dmg = Math.max(
      1,
      Math.round(this.state.playerAtk - this.state.enemyDef * 0.5 + this.rollJitter())
    );
    this.state.enemyHp = Math.max(0, this.state.enemyHp - dmg);
    this.callbacks.onPlaySfx?.("confirm");
    this.callbacks.onCameraShake?.(0.16);
    if (this.playerCharacterId) {
      this.callbacks.onCharacterAnim?.(this.playerCharacterId, "dramatic_pose", "angry");
    }
    if (this.encounter?.enemyCharacterId) {
      this.callbacks.onCharacterAnim?.(this.encounter.enemyCharacterId, "idle", "surprised");
    }
    this.pushLog(`Atacas e infliges ${dmg} de daño.`);

    if (this.state.enemyHp <= 0) {
      this.resolveVictory();
    } else {
      this.resolveEnemyTurn();
    }
    return this.getState();
  }

  playerUseSkill(skillId: string): BattleStateSnapshot | null {
    if (!this.state || this.state.phase !== "player_turn" || !this.questEvents) {
      return this.getState();
    }
    this.syncStatsFromQuestEvents();
    const skill = this.state.skills.find((s) => s.id === skillId);
    if (!skill) return this.getState();
    if (this.state.playerMp < skill.mpCost) {
      this.callbacks.onPlaySfx?.("select");
      this.pushLog(`MP insuficiente para ${skill.name} (${this.state.playerMp}/${skill.mpCost}).`);
      this.emit();
      return this.getState();
    }

    const nextMp = Math.max(0, this.state.playerMp - skill.mpCost);
    this.state.playerMp = nextMp;
    this.questEvents.mutateVariable({ variable: "mp", op: "set", value: nextMp });
    this.callbacks.onPlaySfx?.("magic_sparkle");

    if (skill.kind === "heal") {
      const healed = Math.min(this.state.playerMaxHp - this.state.playerHp, Math.max(1, skill.power));
      const nextHp = Math.min(this.state.playerMaxHp, this.state.playerHp + healed);
      this.state.playerHp = nextHp;
      this.questEvents.mutateVariable({ variable: "hp", op: "set", value: nextHp });
      this.pushLog(`Usas ${skill.name} y recuperas ${healed} HP.`);
      if (this.playerCharacterId) {
        this.callbacks.onCharacterAnim?.(this.playerCharacterId, "wave", "happy");
      }
      this.resolveEnemyTurn();
      return this.getState();
    }

    const dmg = Math.max(
      2,
      Math.round(this.state.playerAtk * 0.8 + skill.power - this.state.enemyDef * 0.4 + this.rollJitter())
    );
    this.state.enemyHp = Math.max(0, this.state.enemyHp - dmg);
    this.callbacks.onCameraShake?.(0.28);
    if (this.playerCharacterId) {
      this.callbacks.onCharacterAnim?.(this.playerCharacterId, "dramatic_pose", "surprised");
    }
    if (this.encounter?.enemyCharacterId) {
      this.callbacks.onCharacterAnim?.(this.encounter.enemyCharacterId, "idle", "surprised");
    }
    this.pushLog(`Usas ${skill.name} e infliges ${dmg} de daño.`);

    if (this.state.enemyHp <= 0) {
      this.resolveVictory();
    } else {
      this.resolveEnemyTurn();
    }
    return this.getState();
  }

  playerDefend(): BattleStateSnapshot | null {
    if (!this.state || this.state.phase !== "player_turn" || !this.questEvents) {
      return this.getState();
    }
    this.syncStatsFromQuestEvents();
    this.state.defending = true;
    const nextMp = this.state.playerMp + 6;
    this.state.playerMp = nextMp;
    this.questEvents.mutateVariable({ variable: "mp", op: "set", value: nextMp });
    this.callbacks.onPlaySfx?.("select");
    this.pushLog("Adoptas postura defensiva (+6 MP, daño reducido 50%).");
    this.resolveEnemyTurn();
    return this.getState();
  }

  playerUseItem(itemId: string): BattleStateSnapshot | null {
    if (!this.state || this.state.phase !== "player_turn" || !this.questEvents) {
      return this.getState();
    }
    const def = this.questEvents.getItemDefinitions().find((i) => i.id === itemId);
    const ok = this.questEvents.useItem(itemId);
    if (!ok) {
      return this.getState();
    }
    this.syncStatsFromQuestEvents();
    this.pushLog(`Usas ${def?.name ?? itemId}.`);
    this.resolveEnemyTurn();
    return this.getState();
  }

  playerFlee(): BattleStateSnapshot | null {
    if (!this.state || this.state.phase !== "player_turn") {
      return this.getState();
    }
    if (!this.state.canFlee) {
      this.callbacks.onPlaySfx?.("select");
      this.pushLog("¡No puedes huir de este combate!");
      this.emit();
      return this.getState();
    }
    this.state.phase = "fled";
    this.state.lastOutcome = {
      result: "fled",
      expGained: 0,
      goldGained: 0,
      leveledUp: false
    };
    this.callbacks.onPlaySfx?.("whoosh");
    this.pushLog("Escapaste del combate.");
    this.emit();
    return this.getState();
  }

  closeBattle(): void {
    if (
      !this.state ||
      this.state.phase === "player_turn" ||
      this.state.phase === "enemy_turn"
    ) {
      return;
    }
    const result = this.state.phase;
    const enc = this.encounter;
    const qe = this.questEvents;
    const maxHp = this.state.playerMaxHp;

    this.state = null;
    this.encounter = null;
    this.questEvents = null;
    this.playerCharacterId = undefined;
    this.emit();

    if (result === "defeat" && qe) {
      qe.mutateVariable({
        variable: "hp",
        op: "set",
        value: Math.max(1, Math.round(maxHp * 0.5))
      });
    }
    if (enc) {
      if (result === "victory" && enc.onVictoryActions?.length) {
        this.callbacks.onRunActions?.(enc.onVictoryActions);
      } else if (result === "defeat" && enc.onDefeatActions?.length) {
        this.callbacks.onRunActions?.(enc.onDefeatActions);
      }
    }
    this.callbacks.onBattleFinished?.(result);
  }

  forceStop(): void {
    if (!this.state && !this.encounter) return;
    this.state = null;
    this.encounter = null;
    this.questEvents = null;
    this.playerCharacterId = undefined;
    this.emit();
  }
}
