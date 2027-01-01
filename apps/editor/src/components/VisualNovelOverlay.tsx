import React, { useEffect, useState } from "react";
import {
  Backpack,
  CheckCircle2,
  FastForward,
  History,
  Lock,
  Save,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  X
} from "lucide-react";
import {
  GAME_UI_THEME_STYLES,
  getTextSpeedTiming,
  resolveGameUiConfig,
  type ControllerMode,
  type DialogueChoice,
  type GameUiConfig,
  type GameVariableValue,
  type ItemDefinition,
  type ProjectGenre,
  type QuestDefinition,
  type ScreenFadeMode
} from "@vrmstage/project-schema";
import type {
  BacklogEntry,
  BattleStateSnapshot,
  DialogueDisplayState,
  GameNotification,
  NearbyTriggerInfo,
  SaveSlotEntry
} from "@vrmstage/engine-core";

interface Props {
  dialogue: DialogueDisplayState;
  backlog: BacklogEntry[];
  screenFade: ScreenFadeMode;
  videoOverlay: { active: boolean; url?: string };
  controllerMode: ControllerMode;
  gameUi?: GameUiConfig;
  genre?: ProjectGenre;
  quests?: QuestDefinition[];
  variables?: Record<string, GameVariableValue>;
  items?: ItemDefinition[];
  inventory?: Record<string, number>;
  equippedItems?: string[];
  battleState?: BattleStateSnapshot | null;
  nearbyTrigger?: NearbyTriggerInfo | null;
  notifications?: GameNotification[];
  showHud?: boolean;
  onAdvance: () => void;
  onChoose: (choice: DialogueChoice) => void;
  onTalkingChange: (speakerId: string | undefined, talking: boolean) => void;
  onReturnToStage?: () => void;
  onInteractTrigger?: () => void;
  onUseItem?: (itemId: string) => void;
  onToggleEquip?: (itemId: string) => void;
  onBattleAttack?: () => void;
  onBattleUseSkill?: (skillId: string) => void;
  onBattleDefend?: () => void;
  onBattleUseItem?: (itemId: string) => void;
  onBattleFlee?: () => void;
  onBattleClose?: () => void;
  onVoiceBlip?: (speakerName?: string) => void;
  onChoiceSfx?: () => void;
  saveSlots?: SaveSlotEntry[];
  onSaveSlot?: (slotId: string) => void;
  onLoadSlot?: (slotId: string) => void;
  onDeleteSlot?: (slotId: string) => void;
  onRefreshSaves?: () => void;
}

export const VisualNovelOverlay: React.FC<Props> = ({
  dialogue,
  backlog,
  screenFade,
  videoOverlay,
  controllerMode,
  gameUi,
  genre,
  quests = [],
  variables = {},
  items = [],
  inventory = {},
  equippedItems = [],
  battleState = null,
  nearbyTrigger = null,
  notifications = [],
  showHud = false,
  onAdvance,
  onChoose,
  onTalkingChange,
  onReturnToStage,
  onInteractTrigger,
  onUseItem,
  onToggleEquip,
  onBattleAttack,
  onBattleUseSkill,
  onBattleDefend,
  onBattleUseItem,
  onBattleFlee,
  onBattleClose,
  onVoiceBlip,
  onChoiceSfx,
  saveSlots = [],
  onSaveSlot,
  onLoadSlot,
  onDeleteSlot,
  onRefreshSaves
}) => {
  const [visibleChars, setVisibleChars] = useState(0);
  const [autoMode, setAutoMode] = useState(false);
  const [skipMode, setSkipMode] = useState(false);
  const [showBacklog, setShowBacklog] = useState(false);
  const [showSaves, setShowSaves] = useState(false);
  const [showInventory, setShowInventory] = useState(false);
  const [battleMenu, setBattleMenu] = useState<"main" | "skills" | "items">("main");

  const ui = resolveGameUiConfig(gameUi, genre);
  const theme = GAME_UI_THEME_STYLES[ui.themePreset];
  const speed = getTextSpeedTiming(ui.textSpeed);
  const isTyping = dialogue.active && visibleChars < dialogue.text.length;

  useEffect(() => {
    if (!battleState?.active || battleState.phase !== "player_turn") {
      setBattleMenu("main");
    }
  }, [battleState?.active, battleState?.phase, battleState?.turn]);

  useEffect(() => {
    setVisibleChars(
      dialogue.choices.length > 0 || speed.intervalMs === 0 ? dialogue.text.length : 0
    );
    if (!dialogue.active || dialogue.choices.length > 0) {
      setSkipMode(false);
    }
  }, [dialogue.text, dialogue.active, dialogue.choices.length, speed.intervalMs]);

  useEffect(() => {
    if (!skipMode || !dialogue.active || dialogue.choices.length > 0 || dialogue.isCinematicLine) {
      return;
    }
    if (visibleChars < dialogue.text.length) {
      setVisibleChars(dialogue.text.length);
      return;
    }
    const timer = setTimeout(() => onAdvance(), 110);
    return () => clearTimeout(timer);
  }, [
    skipMode,
    dialogue.active,
    dialogue.choices.length,
    dialogue.isCinematicLine,
    dialogue.text.length,
    visibleChars,
    onAdvance
  ]);

  useEffect(() => {
    if (!dialogue.active || dialogue.choices.length > 0) {
      onTalkingChange(undefined, false);
      return;
    }
    if (visibleChars >= dialogue.text.length) {
      onTalkingChange(undefined, false);
      if (autoMode && !skipMode && !dialogue.isCinematicLine) {
        const t = setTimeout(() => onAdvance(), speed.autoDelayMs);
        return () => clearTimeout(t);
      }
      return;
    }
    if (speed.intervalMs === 0) {
      setVisibleChars(dialogue.text.length);
      return;
    }
    onTalkingChange(dialogue.speakerId, true);
    const timer = setTimeout(() => {
      if (!dialogue.hasVoiceClip) {
        onVoiceBlip?.(dialogue.speakerName);
      }
      setVisibleChars((c) => Math.min(dialogue.text.length, c + speed.charsPerTick));
    }, speed.intervalMs);
    return () => clearTimeout(timer);
  }, [
    dialogue.active,
    dialogue.text,
    dialogue.speakerId,
    dialogue.speakerName,
    dialogue.hasVoiceClip,
    dialogue.choices.length,
    dialogue.isCinematicLine,
    visibleChars,
    autoMode,
    skipMode,
    speed.autoDelayMs,
    speed.charsPerTick,
    speed.intervalMs,
    onAdvance,
    onTalkingChange,
    onVoiceBlip
  ]);

  const handleBoxClick = () => {
    if (dialogue.choices.length > 0 || dialogue.isCinematicLine) return;
    if (isTyping) {
      setVisibleChars(dialogue.text.length);
    } else {
      onAdvance();
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (battleState?.active && battleMenu !== "main") {
          e.preventDefault();
          setBattleMenu("main");
          return;
        }
        if (showBacklog) {
          e.preventDefault();
          setShowBacklog(false);
        } else if (showSaves) {
          e.preventDefault();
          setShowSaves(false);
        } else if (showInventory) {
          e.preventDefault();
          setShowInventory(false);
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }

      if (battleState?.active) {
        if (battleState.phase === "player_turn") {
          if (e.key === "1") {
            e.preventDefault();
            onBattleAttack?.();
          } else if (e.key === "2") {
            e.preventDefault();
            onBattleDefend?.();
          }
        } else if (
          (battleState.phase === "victory" ||
            battleState.phase === "defeat" ||
            battleState.phase === "fled") &&
          (e.key === "Enter" || e.key === " ")
        ) {
          e.preventDefault();
          onBattleClose?.();
        }
        return;
      }

      if (!dialogue.active || showBacklog || showSaves || showInventory) {
        return;
      }

      if (dialogue.choices.length > 0) {
        if (e.key >= "1" && e.key <= "9") {
          const idx = Number(e.key) - 1;
          const choice = dialogue.choices[idx];
          if (choice) {
            e.preventDefault();
            onChoiceSfx?.();
            onChoose(choice);
          }
        }
        return;
      }

      if (
        (e.key === " " || e.key === "Enter") &&
        tag !== "button" &&
        !dialogue.isCinematicLine
      ) {
        e.preventDefault();
        if (visibleChars < dialogue.text.length) {
          setVisibleChars(dialogue.text.length);
        } else {
          onAdvance();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    battleMenu,
    battleState,
    dialogue.active,
    dialogue.choices,
    dialogue.isCinematicLine,
    dialogue.text.length,
    onAdvance,
    onBattleAttack,
    onBattleClose,
    onBattleDefend,
    onChoiceSfx,
    onChoose,
    showBacklog,
    showInventory,
    showSaves,
    visibleChars
  ]);

  const trackedQuests = quests.filter((q) => q.status === "active" || q.status === "completed");
  const ownedItems = Object.entries(inventory)
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => ({
      id,
      qty,
      def: items.find((i) => i.id === id)
    }));
  const totalItemCount = ownedItems.reduce((sum, entry) => sum + entry.qty, 0);
  const hasRpgHud =
    items.length > 0 ||
    ownedItems.length > 0 ||
    ["hp", "mp", "oro", "nivel", "exp"].some((k) => k in variables);
  const hpVal = typeof variables.hp === "number" ? variables.hp : null;
  const maxHpVal =
    typeof variables.maxHp === "number" && variables.maxHp > 0 ? variables.maxHp : 100;
  const mpVal = typeof variables.mp === "number" ? variables.mp : null;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between">
      {/* Screen Fade Layer */}
      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${
          screenFade === "fade_black"
            ? "bg-black opacity-100"
            : screenFade === "fade_white"
              ? "bg-white opacity-100"
              : "opacity-0"
        }`}
      />

      {/* Pre-recorded Video Cutscene Overlay */}
      {videoOverlay.active && videoOverlay.url && (
        <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-black">
          <video
            src={videoOverlay.url}
            autoPlay
            playsInline
            className="h-full w-full object-contain"
          />
        </div>
      )}

      {/* Top HUD row: 3rd Person controls + RPG Stats/Mochila + Save button + Quest Tracker */}
      <div className="flex items-start justify-between gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          {controllerMode === "third_person" && (
            <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-sky-400/30 bg-slate-950/80 px-3.5 py-2 text-xs text-slate-100 backdrop-blur-md">
              <span className="font-semibold text-sky-300">Modo 3ª Persona</span>
              <span className="text-slate-300">
                WASD: Caminar · Shift: Correr · Espacio: Saltar · E: Interactuar
              </span>
              {onReturnToStage && (
                <button className="studio-btn py-1 text-[11px]" onClick={onReturnToStage}>
                  Volver a Escenario VN
                </button>
              )}
            </div>
          )}
          {(showHud || controllerMode === "third_person") && hasRpgHud && (
            <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-amber-400/30 bg-slate-950/82 px-3 py-1.5 text-[11px] text-slate-100 backdrop-blur-md">
              {hpVal !== null && (
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] font-bold text-rose-300">HP</span>
                  <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full transition-all ${
                        hpVal / maxHpVal < 0.3 ? "bg-rose-500" : "bg-emerald-400"
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, (hpVal / maxHpVal) * 100))}%` }}
                    />
                  </div>
                  <span className="font-mono text-[10px] tabular-nums text-slate-200">
                    {hpVal}/{maxHpVal}
                  </span>
                </div>
              )}
              {mpVal !== null && (
                <div className="flex items-center gap-1">
                  <span className="font-mono text-[10px] font-bold text-sky-300">MP</span>
                  <span className="font-mono text-[10px] tabular-nums text-sky-100">{mpVal}</span>
                </div>
              )}
              {variables.nivel !== undefined && (
                <span className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                  Nv.{String(variables.nivel)}
                </span>
              )}
              {variables.oro !== undefined && (
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                  Oro {String(variables.oro)}
                </span>
              )}
              {variables.exp !== undefined && (
                <span className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
                  EXP {String(variables.exp)}
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowInventory(true)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-200 transition hover:bg-amber-500/25"
              >
                <Backpack className="h-3 w-3" /> Mochila ({totalItemCount})
              </button>
            </div>
          )}
          {(showHud || controllerMode === "third_person") && onSaveSlot && (
            <button
              className="pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-950/85 px-3 py-1.5 text-xs font-medium text-slate-200 backdrop-blur-md transition hover:border-sky-400/60 hover:text-sky-200"
              onClick={() => {
                onRefreshSaves?.();
                setShowSaves(true);
              }}
            >
              <Save className="h-3.5 w-3.5 text-sky-400" /> Guardar / Cargar
            </button>
          )}
        </div>

        {/* Quest Tracker HUD */}
        {(showHud || dialogue.active || controllerMode === "third_person") && trackedQuests.length > 0 && (
          <div className="w-60 space-y-2 rounded-xl border border-amber-400/35 bg-slate-950/80 p-2.5 text-[11px] shadow-lg backdrop-blur-md">
            <div className="flex items-center justify-between font-semibold text-amber-300">
              <span className="flex items-center gap-1.5">
                <ScrollText className="h-3.5 w-3.5" /> Misiones
              </span>
              <span className="font-mono text-[9.5px] text-amber-200/80">
                {trackedQuests.filter((q) => q.status === "completed").length}/{trackedQuests.length}
              </span>
            </div>
            {trackedQuests.map((q) => {
              const total = q.objectives.length;
              const done = q.objectives.filter((o) => o.completed).length;
              const pct = total > 0 ? Math.round((done / total) * 100) : q.status === "completed" ? 100 : 0;
              const firstOpenIdx = q.objectives.findIndex((o) => !o.completed);
              return (
                <div
                  key={q.id}
                  className={`space-y-1 rounded-lg bg-slate-900/55 p-1.5 ${
                    q.status === "completed" ? "opacity-75" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-slate-100">
                    <span className={`truncate ${q.status === "completed" ? "text-emerald-300 line-through" : ""}`}>
                      {q.title}
                    </span>
                    <span
                      className={`shrink-0 font-mono text-[9px] font-bold ${
                        q.status === "completed" ? "text-emerald-400" : "text-amber-300"
                      }`}
                    >
                      {q.status === "completed" ? "LISTO" : `${done}/${total}`}
                    </span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full transition-all duration-300 ${
                        q.status === "completed" ? "bg-emerald-400" : "bg-amber-400"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {q.objectives.map((obj, idx) => (
                    <div key={obj.id} className="flex items-center gap-1.5 text-[10px]">
                      {obj.completed ? (
                        <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                      ) : idx === firstOpenIdx ? (
                        <span className="ml-0.5 mr-0.5 h-2 w-2 shrink-0 rounded-full bg-amber-400 ring-2 ring-amber-400/30" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3 shrink-0 text-slate-600" />
                      )}
                      <span
                        className={
                          obj.completed
                            ? "text-emerald-200/75 line-through"
                            : idx === firstOpenIdx
                              ? "font-medium text-slate-100"
                              : "text-slate-400"
                        }
                      >
                        {obj.label}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Game Event / Quest / Item Notifications */}
      {notifications.length > 0 && (
        <div className="pointer-events-none absolute left-1/2 top-14 z-40 flex -translate-x-1/2 flex-col items-center gap-1.5">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1 text-xs font-semibold shadow-lg backdrop-blur-md ${
                n.kind === "item"
                  ? "border-emerald-400/60 bg-emerald-950/90 text-emerald-100"
                  : n.kind === "quest"
                    ? "border-amber-400/50 bg-amber-950/85 text-amber-200"
                    : "border-fuchsia-400/50 bg-fuchsia-950/85 text-fuchsia-200"
              }`}
            >
              {n.kind === "item" && <Backpack className="h-3.5 w-3.5 text-emerald-300" />}
              {n.kind === "quest" && <ScrollText className="h-3.5 w-3.5 text-amber-300" />}
              <span>{n.message}</span>
            </div>
          ))}
        </div>
      )}

      <div className="flex-1" />

      {/* Interactive 3D Trigger Prompt (floating world-anchored or bottom fallback) */}
      {nearbyTrigger && !dialogue.active && !battleState?.active && (
        nearbyTrigger.screenPos?.visible ? (
          <div
            className="pointer-events-auto absolute z-20"
            style={{
              left: `${nearbyTrigger.screenPos.x * 100}%`,
              top: `${nearbyTrigger.screenPos.y * 100}%`,
              transform: "translate(-50%, -100%)"
            }}
          >
            <div className="relative flex flex-col items-center">
              <button
                type="button"
                title={nearbyTrigger.locked ? nearbyTrigger.lockedMessage : undefined}
                onClick={() => onInteractTrigger?.()}
                className={`flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shadow-2xl backdrop-blur-md transition hover:scale-105 ${
                  nearbyTrigger.locked
                    ? "border-rose-400/75 bg-slate-950/92 text-rose-100 hover:border-rose-300 hover:bg-rose-950/80"
                    : "border-amber-400/75 bg-slate-950/90 text-amber-100 hover:border-amber-300 hover:bg-amber-950/80"
                }`}
              >
                <kbd
                  className={`rounded px-1.5 py-0.5 font-mono text-[10.5px] font-bold shadow ${
                    nearbyTrigger.locked ? "bg-rose-500/85 text-white" : "bg-amber-400 text-slate-950"
                  }`}
                >
                  E
                </kbd>
                {nearbyTrigger.locked && <Lock className="h-3 w-3 text-rose-300" />}
                <span>{nearbyTrigger.promptLabel}</span>
              </button>
              <span
                aria-hidden="true"
                className={`h-0 w-0 border-x-[6px] border-t-[6px] border-x-transparent ${
                  nearbyTrigger.locked ? "border-t-rose-400/75" : "border-t-amber-400/75"
                }`}
              />
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto mx-auto mb-5 flex justify-center px-4">
            <button
              type="button"
              title={nearbyTrigger.locked ? nearbyTrigger.lockedMessage : undefined}
              onClick={() => onInteractTrigger?.()}
              className={`flex cursor-pointer items-center gap-2.5 rounded-full border px-4 py-2 text-xs font-semibold shadow-2xl backdrop-blur-md transition hover:scale-[1.03] ${
                nearbyTrigger.locked
                  ? "border-rose-400/75 bg-slate-950/92 text-rose-100 hover:border-rose-300 hover:bg-rose-950/80"
                  : "border-amber-400/65 bg-slate-950/88 text-amber-100 hover:border-amber-300 hover:bg-amber-950/75"
              }`}
            >
              <kbd
                className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-bold shadow ${
                  nearbyTrigger.locked ? "bg-rose-500/85 text-white" : "bg-amber-400 text-slate-950"
                }`}
              >
                E
              </kbd>
              {nearbyTrigger.locked && <Lock className="h-3 w-3 text-rose-300" />}
              <span>{nearbyTrigger.promptLabel}</span>
            </button>
          </div>
        )
      )}

      {/* Choice Buttons */}
      {dialogue.active && dialogue.choices.length > 0 && (
        <div className="pointer-events-auto mx-auto mb-4 flex w-full max-w-xl flex-col gap-2 px-4">
          {dialogue.choices.map((ch) => (
            <button
              key={ch.id}
              onClick={() => {
                onChoiceSfx?.();
                onChoose(ch);
              }}
              style={{
                backgroundColor: `rgba(${theme.panelBgRgb}, ${ui.dialogueOpacity})`,
                borderColor: ui.accentColor,
                color: theme.textColor
              }}
              className="rounded-xl border px-5 py-3 text-left text-sm font-medium shadow-lg backdrop-blur-md transition hover:brightness-125 cursor-pointer"
            >
              ▸ {ch.label}
            </button>
          ))}
        </div>
      )}

      {/* Visual Novel Dialogue Box */}
      {dialogue.active && (
        <div
          className={
            ui.dialogueLayout === "cinematic"
              ? "pointer-events-auto w-full px-0 mb-0"
              : ui.dialogueLayout === "floating"
                ? "pointer-events-auto mx-auto mb-8 w-full max-w-2xl px-4"
                : "pointer-events-auto mx-auto mb-5 w-full max-w-3xl px-4"
          }
        >
          <div
            onClick={handleBoxClick}
            style={{
              backgroundColor: `rgba(${theme.panelBgRgb}, ${ui.dialogueOpacity})`,
              borderColor: theme.borderColor,
              color: theme.textColor
            }}
            className={
              ui.dialogueLayout === "cinematic"
                ? "relative cursor-pointer rounded-none border border-x-0 border-b-0 px-8 py-5 shadow-2xl backdrop-blur-md"
                : ui.dialogueLayout === "floating"
                  ? "relative cursor-pointer rounded-2xl border p-5 shadow-[0_16px_48px_rgba(0,0,0,0.6)] backdrop-blur-md"
                  : "relative cursor-pointer rounded-2xl border p-5 shadow-2xl backdrop-blur-md"
            }
          >
            {dialogue.speakerName && (
              <div
                style={{ backgroundColor: ui.accentColor }}
                className="absolute -top-4 left-5 rounded-lg px-3.5 py-1 text-xs font-bold tracking-wide text-[#0b1120] shadow"
              >
                {dialogue.speakerName}
              </div>
            )}

            <div className="min-h-[3.2rem] pt-1 text-sm leading-relaxed">
              {dialogue.text.slice(0, visibleChars)}
              {isTyping && (
                <span
                  style={{ color: ui.accentColor }}
                  className="ml-0.5 inline-block animate-pulse"
                >
                  ▍
                </span>
              )}
            </div>

            {!dialogue.isCinematicLine && dialogue.choices.length === 0 && (
              <div
                style={{ color: theme.mutedTextColor }}
                className="mt-2 flex items-center justify-between text-[11px]"
              >
                <div className="flex items-center gap-2">
                  <button
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 transition cursor-pointer ${
                      autoMode ? "bg-white/15 font-semibold" : "hover:bg-white/10"
                    }`}
                    style={autoMode ? { color: ui.accentColor } : undefined}
                    onClick={(e) => {
                      e.stopPropagation();
                      setAutoMode((v) => !v);
                    }}
                  >
                    <FastForward className="h-3 w-3" /> Auto {autoMode ? "ON" : "OFF"}
                  </button>
                  <button
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 transition cursor-pointer ${
                      skipMode ? "bg-amber-500/25 text-amber-300" : "hover:bg-white/10"
                    }`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSkipMode((v) => !v);
                    }}
                  >
                    <FastForward className="h-3 w-3" /> Skip {skipMode ? "ON" : "OFF"}
                  </button>
                  <button
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 hover:bg-white/10 cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowBacklog(true);
                    }}
                  >
                    <History className="h-3 w-3" /> Historial ({backlog.length})
                  </button>
                  {onSaveSlot && (
                    <button
                      className="inline-flex items-center gap-1 rounded px-2 py-0.5 hover:bg-white/10 cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRefreshSaves?.();
                        setShowSaves(true);
                      }}
                    >
                      <Save className="h-3 w-3" /> Guardar / Cargar
                    </button>
                  )}
                </div>
                <span style={{ color: ui.accentColor }}>
                  {isTyping ? "Clic / Espacio para completar" : "Clic / Espacio para continuar ▾"}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Backlog Modal */}
      {showBacklog && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-6 backdrop-blur-sm">
          <div className="flex max-h-[75vh] w-full max-w-xl flex-col rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-sky-300">Historial de Diálogo</h3>
              <button className="studio-btn p-1" onClick={() => setShowBacklog(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto pr-1 text-xs">
              {backlog.map((item, idx) => (
                <div key={idx} className="rounded-lg bg-slate-950/70 p-2.5">
                  <div className="font-semibold text-sky-300">{item.speakerName}</div>
                  <div className="mt-0.5 text-slate-200">{item.text}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4-Slot Save/Load Modal */}
      {showSaves && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-6 backdrop-blur-sm">
          <div className="flex w-full max-w-lg flex-col rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-sky-300">
                <Save className="h-4 w-4" /> Ranuras de Guardado (4 Slots)
              </h3>
              <button className="studio-btn p-1" onClick={() => setShowSaves(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {saveSlots.map((entry, idx) => (
                <div
                  key={entry.slotId}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-100">
                      Ranura {idx + 1}
                      {entry.data ? (
                        <span className="ml-2 text-[11px] font-normal text-sky-300">
                          {entry.data.sceneName}
                        </span>
                      ) : (
                        <span className="ml-2 text-[11px] font-normal text-slate-500">Vacía</span>
                      )}
                    </div>
                    {entry.data && (
                      <div className="mt-0.5 truncate text-[10px] text-slate-400">
                        {new Date(entry.data.savedAt).toLocaleString()}
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {onSaveSlot && (
                      <button
                        className="studio-btn-primary py-1 text-[11px]"
                        onClick={() => onSaveSlot(entry.slotId)}
                      >
                        Guardar
                      </button>
                    )}
                    {entry.data && onLoadSlot && (
                      <button
                        className="studio-btn py-1 text-[11px]"
                        onClick={() => {
                          onLoadSlot(entry.slotId);
                          setShowSaves(false);
                        }}
                      >
                        Cargar
                      </button>
                    )}
                    {entry.data && onDeleteSlot && (
                      <button
                        className="studio-btn p-1 text-rose-400 hover:border-rose-500/50"
                        title="Eliminar ranura"
                        onClick={() => onDeleteSlot(entry.slotId)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* RPG Inventory (Mochila) Modal */}
      {showInventory && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-6 backdrop-blur-sm">
          <div className="flex max-h-[75vh] w-full max-w-md flex-col rounded-2xl border border-amber-400/35 bg-slate-900 p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-amber-300">
                <Backpack className="h-4 w-4" /> Mochila ({totalItemCount})
              </h3>
              <button className="studio-btn p-1" onClick={() => setShowInventory(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto pr-1 text-xs">
              {ownedItems.length === 0 ? (
                <div className="py-6 text-center text-slate-400">Tu mochila está vacía.</div>
              ) : (
                ownedItems.map(({ id, qty, def }) => {
                  const isEquipped = equippedItems.includes(id);
                  const isEquipment = def?.kind === "equipment";
                  const canUse =
                    Boolean(onUseItem) &&
                    Boolean(
                      def &&
                        (def.kind === "consumable" || (def.statEffects?.length ?? 0) > 0)
                    );
                  const kindLabel =
                    def?.kind === "consumable"
                      ? "Consumible"
                      : def?.kind === "key"
                        ? "Llave"
                        : def?.kind === "equipment"
                          ? "Equipo"
                          : def?.kind === "material"
                            ? "Material"
                            : "Ítem";
                  return (
                    <div
                      key={id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/80 p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-semibold text-slate-100">
                            {def?.name ?? id}
                          </span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-medium text-amber-200">
                            {kindLabel}
                          </span>
                          <span className="font-mono text-[10px] text-amber-300">×{qty}</span>
                          {def?.atkBonus ? (
                            <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-rose-200">
                              ATK +{def.atkBonus}
                            </span>
                          ) : null}
                          {def?.defBonus ? (
                            <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-sky-200">
                              DEF +{def.defBonus}
                            </span>
                          ) : null}
                        </div>
                        {def?.description && (
                          <p className="mt-0.5 text-[10.5px] text-slate-400">{def.description}</p>
                        )}
                      </div>
                      {isEquipment && onToggleEquip && (
                        <button
                          type="button"
                          onClick={() => onToggleEquip(id)}
                          className={`shrink-0 cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                            isEquipped
                              ? "bg-sky-500/30 text-sky-100 ring-1 ring-sky-400/60 hover:bg-sky-500/40"
                              : "bg-slate-800 text-slate-100 hover:bg-slate-700"
                          }`}
                        >
                          {isEquipped ? "Equipado ✓" : "Equipar"}
                        </button>
                      )}
                      {canUse && (
                        <button
                          type="button"
                          onClick={() => onUseItem?.(id)}
                          className="studio-btn-primary shrink-0 py-1 px-2.5 text-[11px]"
                        >
                          Usar
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3D Turn-Based RPG Battle HUD */}
      {battleState?.active && (() => {
        const enemyPct = Math.max(0, Math.min(100, (battleState.enemyHp / Math.max(1, battleState.enemyMaxHp)) * 100));
        const playerPct = Math.max(0, Math.min(100, (battleState.playerHp / Math.max(1, battleState.playerMaxHp)) * 100));
        const isFinished =
          battleState.phase === "victory" ||
          battleState.phase === "defeat" ||
          battleState.phase === "fled";
        const battleConsumables = ownedItems.filter(
          ({ def }) => def && (def.kind === "consumable" || (def.statEffects?.length ?? 0) > 0)
        );
        return (
          <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-4">
            {/* Upper Enemy Card */}
            <div className="pointer-events-auto mx-auto w-full max-w-md rounded-2xl border p-3 shadow-2xl backdrop-blur-md"
              style={{
                backgroundColor: `rgba(${theme.panelBgRgb}, 0.9)`,
                borderColor: "rgba(244, 63, 94, 0.55)",
                color: theme.textColor
              }}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="flex items-center gap-1.5 text-rose-200">
                  <Swords className="h-3.5 w-3.5 text-rose-400" />
                  {battleState.enemyName}
                </span>
                <span className="font-mono text-[10.5px] text-rose-300">
                  Turno {battleState.turn} · HP {battleState.enemyHp}/{battleState.enemyMaxHp}
                </span>
              </div>
              <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-900/90 ring-1 ring-white/10">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-300"
                  style={{ width: `${enemyPct}%` }}
                />
              </div>
            </div>

            {/* Lower Player Battle Panel */}
            <div
              className="pointer-events-auto mx-auto w-full max-w-2xl space-y-2.5 rounded-2xl border p-4 shadow-2xl backdrop-blur-md"
              style={{
                backgroundColor: `rgba(${theme.panelBgRgb}, ${Math.max(0.88, ui.dialogueOpacity)})`,
                borderColor: theme.borderColor,
                color: theme.textColor
              }}
            >
              {/* Battle Log (last 4 entries) */}
              <div className="space-y-0.5 rounded-lg bg-slate-950/65 px-3 py-2 text-[11px] leading-snug text-slate-200">
                {battleState.log.slice(-4).map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </div>

              {/* Player Stats Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 font-semibold">
                  <span style={{ color: ui.accentColor }}>Nv {battleState.playerLevel}</span>
                  <span>HP {battleState.playerHp}/{battleState.playerMaxHp}</span>
                  <span className="text-sky-300">MP {battleState.playerMp}</span>
                  <span className="font-mono text-[10px] text-rose-300">ATK {battleState.playerAtk}</span>
                  <span className="font-mono text-[10px] text-sky-200">DEF {battleState.playerDef}</span>
                </div>
                <div className="h-2 w-40 overflow-hidden rounded-full bg-slate-900/90">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-300"
                    style={{ width: `${playerPct}%` }}
                  />
                </div>
              </div>

              {/* Battle Commands or Outcome */}
              {isFinished ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2.5">
                  <div className="text-xs font-semibold">
                    {battleState.phase === "victory" && (
                      <span className="text-emerald-300">
                        ¡Victoria! +{battleState.lastOutcome?.expGained ?? 0} EXP · +
                        {battleState.lastOutcome?.goldGained ?? 0} Oro
                        {battleState.lastOutcome?.itemName
                          ? ` · +${battleState.lastOutcome.itemQty ?? 1} ${battleState.lastOutcome.itemName}`
                          : ""}
                        {battleState.lastOutcome?.leveledUp
                          ? ` · ¡Subiste a Nivel ${battleState.lastOutcome.newLevel}!`
                          : ""}
                      </span>
                    )}
                    {battleState.phase === "defeat" && (
                      <span className="text-rose-300">
                        Derrota — regresarás con la mitad de tu HP.
                      </span>
                    )}
                    {battleState.phase === "fled" && (
                      <span className="text-amber-200">Escapaste del combate.</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onBattleClose?.()}
                    style={{ backgroundColor: ui.accentColor }}
                    className="cursor-pointer rounded-lg px-4 py-1.5 text-xs font-bold text-[#0b1120] transition hover:brightness-110"
                  >
                    Continuar (Enter)
                  </button>
                </div>
              ) : battleMenu === "skills" ? (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap gap-1.5">
                    {battleState.skills.map((sk) => {
                      const canAfford = battleState.playerMp >= sk.mpCost;
                      return (
                        <button
                          key={sk.id}
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onBattleUseSkill?.(sk.id)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-fuchsia-400/45 bg-fuchsia-950/55 px-3 py-1.5 text-[11px] font-semibold text-fuchsia-100 transition hover:bg-fuchsia-900/70 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Sparkles className="h-3 w-3 text-fuchsia-300" />
                          <span>{sk.name}</span>
                          <span className="font-mono text-[9.5px] text-sky-300">{sk.mpCost} MP</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setBattleMenu("main")}
                      className="cursor-pointer rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-[11px] text-slate-200 hover:bg-slate-800"
                    >
                      Volver (Esc)
                    </button>
                  </div>
                </div>
              ) : battleMenu === "items" ? (
                <div className="flex flex-wrap gap-1.5">
                  {battleConsumables.length === 0 ? (
                    <span className="py-1 text-[11px] text-slate-400">Sin consumibles disponibles.</span>
                  ) : (
                    battleConsumables.map(({ id, qty, def }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onBattleUseItem?.(id)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-950/55 px-3 py-1.5 text-[11px] font-semibold text-amber-100 transition hover:bg-amber-900/70"
                      >
                        <Backpack className="h-3 w-3 text-amber-300" />
                        <span>{def?.name ?? id}</span>
                        <span className="font-mono text-[9.5px] text-amber-300">×{qty}</span>
                      </button>
                    ))
                  )}
                  <button
                    type="button"
                    onClick={() => setBattleMenu("main")}
                    className="cursor-pointer rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-[11px] text-slate-200 hover:bg-slate-800"
                  >
                    Volver (Esc)
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onBattleAttack?.()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-rose-500 px-3.5 py-2 text-xs font-bold text-white shadow transition hover:bg-rose-400"
                  >
                    <Swords className="h-3.5 w-3.5" /> Atacar (1)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBattleMenu("skills")}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-fuchsia-400/50 bg-fuchsia-950/60 px-3 py-2 text-xs font-semibold text-fuchsia-100 transition hover:bg-fuchsia-900/75"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-fuchsia-300" /> Habilidades
                  </button>
                  <button
                    type="button"
                    onClick={() => onBattleDefend?.()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-950/60 px-3 py-2 text-xs font-semibold text-sky-100 transition hover:bg-sky-900/75"
                  >
                    <Shield className="h-3.5 w-3.5 text-sky-300" /> Defender (2)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBattleMenu("items")}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-950/60 px-3 py-2 text-xs font-semibold text-amber-100 transition hover:bg-amber-900/75"
                  >
                    <Backpack className="h-3.5 w-3.5 text-amber-300" /> Mochila
                  </button>
                  {battleState.canFlee && (
                    <button
                      type="button"
                      onClick={() => onBattleFlee?.()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
                    >
                      Huir
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
};
