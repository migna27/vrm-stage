import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  createSampleProject,
  type ControllerMode,
  type DialogueChoice,
  type GameVariableValue,
  type ItemDefinition,
  type ProjectGenre,
  type QuestDefinition,
  type ScreenFadeMode,
  type VRMStageProject
} from "@vrmstage/project-schema";
import {
  VRMStageEngine,
  type BacklogEntry,
  type DialogueDisplayState,
  type GameNotification,
  type NearbyTriggerInfo,
  type SaveSlotEntry
} from "@vrmstage/engine-core";

function base64ToBlob(base64: string, mime: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime || "application/octet-stream" });
}

function hydrateEmbeddedAssets(
  project: VRMStageProject,
  embedded: Record<string, { mime: string; base64: string }> | undefined
): { project: VRMStageProject; objectUrls: string[] } {
  if (!embedded) return { project, objectUrls: [] };
  const objectUrls: string[] = [];
  const nextAssets = project.assets.map((asset) => {
    const entry =
      embedded[asset.id] ??
      (asset.bundlePath ? embedded[asset.bundlePath] : undefined) ??
      (asset.bundlePath ? embedded[`./${asset.bundlePath}`] : undefined) ??
      embedded[asset.url];
    if (!entry) return asset;
    const blob = base64ToBlob(entry.base64, entry.mime);
    const url = URL.createObjectURL(blob);
    objectUrls.push(url);
    return { ...asset, url };
  });
  return {
    project: { ...project, assets: nextAssets },
    objectUrls
  };
}

export const PlayerApp: React.FC = () => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<VRMStageEngine | null>(null);
  const loadedProjectRef = useRef<VRMStageProject | null>(null);
  const [title, setTitle] = useState("VRMStage Player");
  const [genre, setGenre] = useState<ProjectGenre | undefined>(undefined);
  const [hasThirdPersonPlayer, setHasThirdPersonPlayer] = useState(false);
  const [started, setStarted] = useState(false);
  const [dialogue, setDialogue] = useState<DialogueDisplayState>({
    active: false,
    speakerName: "",
    text: "",
    choices: []
  });
  const [visibleChars, setVisibleChars] = useState(0);
  const [autoMode, setAutoMode] = useState(false);
  const [skipMode, setSkipMode] = useState(false);
  const [showBacklog, setShowBacklog] = useState(false);
  const [showInventory, setShowInventory] = useState(false);
  const [backlog, setBacklog] = useState<BacklogEntry[]>([]);
  const [screenFade, setScreenFade] = useState<ScreenFadeMode>("none");
  const [videoOverlay, setVideoOverlay] = useState<{ active: boolean; url?: string }>({
    active: false
  });
  const [mode, setMode] = useState<ControllerMode>("vn_stage");
  const [quests, setQuests] = useState<QuestDefinition[]>([]);
  const [variables, setVariables] = useState<Record<string, GameVariableValue>>({});
  const [items, setItems] = useState<ItemDefinition[]>([]);
  const [inventory, setInventory] = useState<Record<string, number>>({});
  const [nearbyTrigger, setNearbyTrigger] = useState<NearbyTriggerInfo | null>(null);
  const [notifications, setNotifications] = useState<GameNotification[]>([]);
  const [saveSlots, setSaveSlots] = useState<SaveSlotEntry[]>([]);
  const [savesModalOpen, setSavesModalOpen] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const [touchControlsVisible, setTouchControlsVisible] = useState(() => {
    if (typeof window === "undefined") return false;
    return "ontouchstart" in window || (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0);
  });

  const virtualStateRef = useRef({ moveX: 0, moveY: 0, run: false, jump: false });

  const pushVirtualInput = useCallback((patch: Partial<{ moveX: number; moveY: number; run: boolean; jump: boolean }>) => {
    virtualStateRef.current = { ...virtualStateRef.current, ...patch };
    engineRef.current?.setVirtualControllerInput(virtualStateRef.current);
  }, []);

  const refreshSaves = useCallback(() => {
    setSaveSlots(engineRef.current?.saves.listSlots() ?? []);
  }, []);

  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    const engine = new VRMStageEngine(container);
    engineRef.current = engine;
    let createdObjectUrls: string[] = [];

    const unsubs = [
      engine.events.on("dialogueState", (s) => {
        setDialogue(s);
        setVisibleChars(s.choices.length > 0 ? s.text.length : 0);
        setBacklog(engine.dialogueRunner.getBacklog());
        if (!s.active || s.choices.length > 0) {
          setSkipMode(false);
        }
      }),
      engine.events.on("screenFade", (f) => setScreenFade(f)),
      engine.events.on("videoOverlay", (v) => setVideoOverlay(v)),
      engine.events.on("controllerModeChanged", ({ mode: nextMode }) => {
        setMode(nextMode);
        if (nextMode !== "third_person") {
          virtualStateRef.current = { moveX: 0, moveY: 0, run: false, jump: false };
          engine.setVirtualControllerInput(virtualStateRef.current);
        }
      }),
      engine.events.on("questsChanged", (nextQuests) => setQuests(nextQuests)),
      engine.events.on("variablesChanged", (nextVars) => setVariables(nextVars)),
      engine.events.on("inventoryChanged", (nextInv) => setInventory(nextInv)),
      engine.events.on("nearbyTriggerChanged", (nextNearby) => setNearbyTrigger(nextNearby)),
      engine.events.on("gameNotification", (notif) => {
        setNotifications((prev) => [...prev.slice(-2), notif]);
        setTimeout(() => {
          setNotifications((prev) => prev.filter((item) => item.id !== notif.id));
        }, 3200);
      })
    ];

    const applyProject = (proj: VRMStageProject) => {
      loadedProjectRef.current = proj;
      setTitle(proj.meta.title);
      setGenre(proj.meta.genre);
      setItems(proj.items ?? []);
      const activeScene =
        proj.scenes.find((s) => s.id === proj.activeSceneId) ?? proj.scenes[0];
      const has3p = Boolean(activeScene?.characters.some((c) => c.controllerMode === "third_person"));
      setHasThirdPersonPlayer(has3p);
      setMode(has3p ? "third_person" : "vn_stage");
      document.title = proj.meta.title;
      engine.syncProject(proj, true);
      setSaveSlots(engine.saves.listSlots());
    };

    // Priority 1: Embedded single-file / pre-injected project manifest
    if (window.__VRMSTAGE_PROJECT__) {
      const hydrated = hydrateEmbeddedAssets(
        window.__VRMSTAGE_PROJECT__,
        window.__VRMSTAGE_EMBEDDED_ASSETS__
      );
      createdObjectUrls = hydrated.objectUrls;
      applyProject(hydrated.project);
    } else {
      // Priority 2: ./project.vrmproj.json alongside player dist
      fetch("./project.vrmproj.json")
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("no bundled project"))))
        .then((proj: VRMStageProject) => {
          applyProject(proj);
        })
        .catch(() => {
          // Priority 3: Built-in sample project fallback
          applyProject(createSampleProject());
        });
    }

    return () => {
      unsubs.forEach((u) => u());
      engine.dispose();
      for (const u of createdObjectUrls) {
        URL.revokeObjectURL(u);
      }
    };
  }, []);

  useEffect(() => {
    if (!skipMode || !dialogue.active || dialogue.choices.length > 0 || dialogue.isCinematicLine) {
      return;
    }
    if (visibleChars < dialogue.text.length) {
      setVisibleChars(dialogue.text.length);
      return;
    }
    const timer = setTimeout(() => engineRef.current?.advanceDialogue(), 110);
    return () => clearTimeout(timer);
  }, [skipMode, dialogue.active, dialogue.choices.length, dialogue.isCinematicLine, dialogue.text.length, visibleChars]);

  useEffect(() => {
    if (!dialogue.active || dialogue.choices.length > 0) {
      engineRef.current?.setTalking(undefined, false);
      return;
    }
    if (visibleChars >= dialogue.text.length) {
      engineRef.current?.setTalking(undefined, false);
      if (autoMode && !skipMode && !dialogue.isCinematicLine) {
        const t = setTimeout(() => engineRef.current?.advanceDialogue(), 1700);
        return () => clearTimeout(t);
      }
      return;
    }
    engineRef.current?.setTalking(dialogue.speakerId, true);
    const t = setTimeout(() => {
      engineRef.current?.playVoiceBlip(dialogue.speakerName);
      setVisibleChars((c) => Math.min(dialogue.text.length, c + 2));
    }, 24);
    return () => clearTimeout(t);
  }, [dialogue, visibleChars, autoMode, skipMode]);

  const handleStart = () => {
    setStarted(true);
    const engine = engineRef.current;
    if (!engine) return;
    engine.playSfx("confirm");
    engine.resetGameplayState();
    engine.setAiSimulationActive(true);
    const proj = loadedProjectRef.current;
    const activeScene =
      proj?.scenes.find((s) => s.id === proj.activeSceneId) ?? proj?.scenes[0];
    const thirdPersonChar = activeScene?.characters.find(
      (c) => c.controllerMode === "third_person"
    );
    if (genre === "rpg_3d" || (hasThirdPersonPlayer && genre !== "vn_3d")) {
      if (thirdPersonChar) {
        engine.setControllerMode("third_person", thirdPersonChar.id);
      }
      return;
    }
    engine.startDialogue();
  };

  const handleToggleAudio = () => {
    setAudioMuted((prev) => {
      const next = !prev;
      engineRef.current?.setAudioMuted(next);
      return next;
    });
  };

  const handleSaveSlot = (slotId: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.captureSaveSnapshot(slotId);
    engine.playSfx("confirm");
    refreshSaves();
  };

  const handleLoadSlot = (slotId: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    const saved = engine.saves.load(slotId);
    if (!saved) return;
    setStarted(true);
    setSavesModalOpen(false);
    engine.setAiSimulationActive(true);
    engine.playSfx("confirm");
    engine.restoreSaveSnapshot(saved);
    refreshSaves();
  };

  const handleDeleteSlot = (slotId: string) => {
    engineRef.current?.saves.delete(slotId);
    refreshSaves();
  };

  const handleAdvance = useCallback(() => {
    if (dialogue.choices.length > 0 || dialogue.isCinematicLine) return;
    if (visibleChars < dialogue.text.length) {
      setVisibleChars(dialogue.text.length);
    } else {
      engineRef.current?.advanceDialogue();
    }
  }, [dialogue, visibleChars]);

  const handleChoose = useCallback((choice: DialogueChoice) => {
    engineRef.current?.playSfx("select");
    engineRef.current?.chooseDialogue(choice);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showBacklog) {
          e.preventDefault();
          setShowBacklog(false);
        } else if (savesModalOpen) {
          e.preventDefault();
          setSavesModalOpen(false);
        } else if (showInventory) {
          e.preventDefault();
          setShowInventory(false);
        }
        return;
      }

      if (!started || !dialogue.active || showBacklog || savesModalOpen || showInventory) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }

      if (dialogue.choices.length > 0) {
        if (e.key >= "1" && e.key <= "9") {
          const idx = Number(e.key) - 1;
          const choice = dialogue.choices[idx];
          if (choice) {
            e.preventDefault();
            handleChoose(choice);
          }
        }
        return;
      }

      if ((e.key === " " || e.key === "Enter") && tag !== "button" && !dialogue.isCinematicLine) {
        e.preventDefault();
        handleAdvance();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialogue, handleAdvance, handleChoose, savesModalOpen, showBacklog, showInventory, started]);

  const hasAnySave = saveSlots.some((s) => s.data !== null);
  const trackedQuests = quests.filter((q) => q.status === "active" || q.status === "completed");
  const isTyping = dialogue.active && visibleChars < dialogue.text.length;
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
    <div className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-black">
      <div ref={viewportRef} className="flex h-full w-full items-center justify-center" />

      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${
          screenFade === "fade_black"
            ? "bg-black opacity-100"
            : screenFade === "fade_white"
              ? "bg-white opacity-100"
              : "opacity-0"
        }`}
      />

      {videoOverlay.active && videoOverlay.url && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black">
          <video src={videoOverlay.url} autoPlay playsInline className="h-full w-full object-contain" />
        </div>
      )}

      {!started && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-slate-950/60 backdrop-blur-xs">
          <h1 className="mb-2 text-3xl font-extrabold tracking-tight text-white drop-shadow">{title}</h1>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={handleStart}
              className="cursor-pointer rounded-xl bg-sky-500 px-6 py-2.5 text-sm font-bold text-slate-950 shadow-lg transition hover:bg-sky-400"
            >
              {genre === "rpg_3d" || (hasThirdPersonPlayer && genre !== "vn_3d")
                ? "▶ Iniciar Aventura"
                : "▶ Iniciar Historia"}
            </button>
            {hasAnySave && (
              <button
                onClick={() => {
                  refreshSaves();
                  setSavesModalOpen(true);
                }}
                className="cursor-pointer rounded-xl border border-sky-400/60 bg-slate-900/90 px-5 py-2.5 text-sm font-semibold text-sky-200 shadow-lg transition hover:bg-slate-800"
              >
                Continuar (Cargar Partida)
              </button>
            )}
          </div>
        </div>
      )}

      {started && (
        <div className="absolute left-4 top-4 z-20 flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              refreshSaves();
              setSavesModalOpen(true);
            }}
            className="cursor-pointer rounded-xl border border-slate-700/80 bg-slate-950/85 px-3 py-1.5 text-xs font-medium text-slate-200 backdrop-blur transition hover:border-sky-400/60 hover:text-sky-200"
          >
            Guardar / Cargar
          </button>
          <button
            onClick={handleToggleAudio}
            className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-medium backdrop-blur transition ${
              audioMuted
                ? "border-rose-500/50 bg-rose-950/70 text-rose-200"
                : "border-slate-700/80 bg-slate-950/85 text-slate-200 hover:border-sky-400/60"
            }`}
          >
            {audioMuted ? "Audio OFF" : "Audio ON"}
          </button>
          {hasRpgHud && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-400/30 bg-slate-950/82 px-3 py-1.5 text-[11px] text-slate-100 backdrop-blur">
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
                className="cursor-pointer rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-200 transition hover:bg-amber-500/25"
              >
                Mochila ({totalItemCount})
              </button>
            </div>
          )}
          {mode === "third_person" && (
            <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-sky-400/30 bg-slate-950/80 px-3.5 py-1.5 text-xs text-slate-200 backdrop-blur">
              <span className="hidden sm:inline">
                WASD / Gamepad: Mover · Shift: Correr · Espacio: Saltar · E: Interactuar
              </span>
              <button
                onClick={() => setTouchControlsVisible((v) => !v)}
                className={`cursor-pointer rounded border px-2 py-0.5 text-[11px] font-medium ${
                  touchControlsVisible
                    ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                    : "border-slate-600 bg-slate-900 text-slate-300"
                }`}
              >
                Controles Táctiles
              </button>
              <button
                onClick={() => {
                  engineRef.current?.setControllerMode("vn_stage");
                  engineRef.current?.startDialogue();
                }}
                className="cursor-pointer rounded bg-sky-500 px-2.5 py-1 font-semibold text-slate-950"
              >
                Volver a Historia
              </button>
            </div>
          )}
        </div>
      )}

      {started && nearbyTrigger && !dialogue.active && (
        <div className="pointer-events-auto absolute inset-x-0 bottom-20 z-20 flex justify-center px-4 sm:bottom-8">
          <button
            type="button"
            onClick={() => engineRef.current?.interactWithNearbyTrigger()}
            className="flex cursor-pointer items-center gap-2.5 rounded-full border border-amber-400/65 bg-slate-950/88 px-4 py-2 text-xs font-semibold text-amber-100 shadow-2xl backdrop-blur-md transition hover:scale-[1.03] hover:border-amber-300 hover:bg-amber-950/75"
          >
            <kbd className="rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-950 shadow">
              E
            </kbd>
            <span>{nearbyTrigger.promptLabel}</span>
          </button>
        </div>
      )}

      {started && mode === "third_person" && touchControlsVisible && (
        <div className="pointer-events-none absolute inset-x-4 bottom-5 z-20 flex items-end justify-between select-none">
          {/* Virtual D-Pad */}
          <div className="pointer-events-auto grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-700/60 bg-slate-950/60 p-2 backdrop-blur-sm">
            <div />
            <button
              onPointerDown={() => pushVirtualInput({ moveY: 1 })}
              onPointerUp={() => pushVirtualInput({ moveY: 0 })}
              onPointerLeave={() => pushVirtualInput({ moveY: 0 })}
              onPointerCancel={() => pushVirtualInput({ moveY: 0 })}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-600/70 bg-slate-900/90 text-base text-slate-100 active:bg-sky-500/40"
              aria-label="Arriba"
            >
              ▲
            </button>
            <div />
            <button
              onPointerDown={() => pushVirtualInput({ moveX: -1 })}
              onPointerUp={() => pushVirtualInput({ moveX: 0 })}
              onPointerLeave={() => pushVirtualInput({ moveX: 0 })}
              onPointerCancel={() => pushVirtualInput({ moveX: 0 })}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-600/70 bg-slate-900/90 text-base text-slate-100 active:bg-sky-500/40"
              aria-label="Izquierda"
            >
              ◀
            </button>
            <button
              onPointerDown={() => pushVirtualInput({ moveY: -1 })}
              onPointerUp={() => pushVirtualInput({ moveY: 0 })}
              onPointerLeave={() => pushVirtualInput({ moveY: 0 })}
              onPointerCancel={() => pushVirtualInput({ moveY: 0 })}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-600/70 bg-slate-900/90 text-base text-slate-100 active:bg-sky-500/40"
              aria-label="Abajo"
            >
              ▼
            </button>
            <button
              onPointerDown={() => pushVirtualInput({ moveX: 1 })}
              onPointerUp={() => pushVirtualInput({ moveX: 0 })}
              onPointerLeave={() => pushVirtualInput({ moveX: 0 })}
              onPointerCancel={() => pushVirtualInput({ moveX: 0 })}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-600/70 bg-slate-900/90 text-base text-slate-100 active:bg-sky-500/40"
              aria-label="Derecha"
            >
              ▶
            </button>
          </div>

          {/* Action buttons */}
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-slate-700/60 bg-slate-950/60 p-2 backdrop-blur-sm">
            {nearbyTrigger && !dialogue.active && (
              <button
                type="button"
                onClick={() => engineRef.current?.interactWithNearbyTrigger()}
                className="flex h-12 items-center justify-center rounded-xl border border-amber-400/70 bg-amber-500/25 px-3 text-xs font-bold text-amber-100 active:bg-amber-500/45"
              >
                Interactuar (E)
              </button>
            )}
            <button
              onPointerDown={() => pushVirtualInput({ run: true })}
              onPointerUp={() => pushVirtualInput({ run: false })}
              onPointerLeave={() => pushVirtualInput({ run: false })}
              onPointerCancel={() => pushVirtualInput({ run: false })}
              className="flex h-12 w-16 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-950/80 text-xs font-bold text-amber-200 active:bg-amber-500/40"
            >
              Correr
            </button>
            <button
              onPointerDown={() => pushVirtualInput({ jump: true })}
              onPointerUp={() => pushVirtualInput({ jump: false })}
              onPointerLeave={() => pushVirtualInput({ jump: false })}
              onPointerCancel={() => pushVirtualInput({ jump: false })}
              className="flex h-14 w-16 items-center justify-center rounded-xl border border-sky-400/60 bg-sky-950/85 text-xs font-bold text-sky-200 active:bg-sky-500/40"
            >
              Saltar
            </button>
          </div>
        </div>
      )}

      {started && trackedQuests.length > 0 && (
        <div className="pointer-events-none absolute right-4 top-4 z-20 w-60 space-y-2 rounded-xl border border-amber-400/35 bg-slate-950/80 p-2.5 text-[11px] backdrop-blur-md">
          <div className="font-semibold text-amber-300">Misiones</div>
          {trackedQuests.map((q) => (
            <div key={q.id} className="space-y-1">
              <div className={q.status === "completed" ? "font-medium text-emerald-300 line-through" : "font-medium text-slate-100"}>
                {q.title}
              </div>
              {q.objectives.map((obj) => (
                <div key={obj.id} className={`text-[10px] ${obj.completed ? "text-emerald-300/80 line-through" : "text-slate-300"}`}>
                  {obj.completed ? "✓" : "○"} {obj.label}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {notifications.length > 0 && (
        <div className="pointer-events-none absolute left-1/2 top-4 z-30 flex -translate-x-1/2 flex-col items-center gap-1.5">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`rounded-full border px-4 py-1 text-xs font-semibold shadow-lg backdrop-blur-md ${
                n.kind === "quest"
                  ? "border-amber-400/50 bg-amber-950/85 text-amber-200"
                  : "border-fuchsia-400/50 bg-fuchsia-950/85 text-fuchsia-200"
              }`}
            >
              {n.message}
            </div>
          ))}
        </div>
      )}

      {dialogue.active && (
        <div className="absolute inset-x-0 bottom-5 z-20 mx-auto flex max-w-3xl flex-col gap-3 px-4">
          {dialogue.choices.length > 0 && (
            <div className="mx-auto flex w-full max-w-xl flex-col gap-2">
              {dialogue.choices.map((ch, idx) => (
                <button
                  key={ch.id}
                  onClick={() => handleChoose(ch)}
                  className="cursor-pointer rounded-xl border border-sky-400/50 bg-slate-950/85 px-5 py-3 text-left text-sm font-medium text-white backdrop-blur transition hover:bg-sky-500/20"
                >
                  <span className="mr-2 font-mono text-xs text-sky-400">{idx + 1}.</span>▸ {ch.label}
                </button>
              ))}
            </div>
          )}

          <div
            onClick={handleAdvance}
            className="relative cursor-pointer rounded-2xl border border-slate-600/50 bg-slate-950/85 p-5 shadow-2xl backdrop-blur-md"
          >
            {dialogue.speakerName && (
              <div className="absolute -top-4 left-5 rounded-lg bg-sky-500 px-3.5 py-1 text-xs font-bold text-slate-950">
                {dialogue.speakerName}
              </div>
            )}
            <p className="min-h-[3rem] pt-1 text-sm leading-relaxed text-slate-100">
              {dialogue.text.slice(0, visibleChars)}
              {isTyping && <span className="ml-0.5 inline-block animate-pulse text-sky-400">▍</span>}
            </p>
            {!dialogue.isCinematicLine && dialogue.choices.length === 0 && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setAutoMode((v) => !v);
                    }}
                    className={`cursor-pointer rounded px-2 py-0.5 transition ${
                      autoMode ? "bg-sky-500/25 text-sky-300" : "hover:bg-slate-800"
                    }`}
                  >
                    Auto {autoMode ? "ON" : "OFF"}
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setSkipMode((v) => !v);
                    }}
                    className={`cursor-pointer rounded px-2 py-0.5 transition ${
                      skipMode ? "bg-amber-500/25 text-amber-300" : "hover:bg-slate-800"
                    }`}
                  >
                    Skip {skipMode ? "ON" : "OFF"}
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setBacklog(engineRef.current?.dialogueRunner.getBacklog() ?? []);
                      setShowBacklog(true);
                    }}
                    className="cursor-pointer rounded px-2 py-0.5 transition hover:bg-slate-800"
                  >
                    Historial ({backlog.length})
                  </button>
                </div>
                <span className="text-sky-300">
                  {isTyping ? "Clic / Espacio para completar" : "Clic / Espacio para continuar ▾"}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {showBacklog && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-6 backdrop-blur-sm">
          <div className="flex max-h-[75vh] w-full max-w-xl flex-col rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-sky-300">Historial de Diálogo</h2>
              <button
                onClick={() => setShowBacklog(false)}
                className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
              >
                Cerrar
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto pr-1 text-xs">
              {backlog.length === 0 ? (
                <div className="py-6 text-center text-slate-500">Aún no hay líneas registradas.</div>
              ) : (
                backlog.map((item, idx) => (
                  <div key={idx} className="rounded-lg bg-slate-950/70 p-2.5">
                    <div className="font-semibold text-sky-300">{item.speakerName}</div>
                    <div className="mt-0.5 text-slate-200">{item.text}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {savesModalOpen && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-6 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-sky-300">Ranuras de Guardado (4 Slots)</h2>
              <button
                onClick={() => setSavesModalOpen(false)}
                className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
              >
                Cerrar
              </button>
            </div>
            <div className="space-y-2">
              {saveSlots.map((slot, idx) => (
                <div
                  key={slot.slotId}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-100">
                      Ranura {idx + 1}
                      {slot.data ? (
                        <span className="ml-2 font-normal text-sky-300">{slot.data.sceneName}</span>
                      ) : (
                        <span className="ml-2 font-normal text-slate-500">Vacía</span>
                      )}
                    </div>
                    {slot.data && (
                      <div className="mt-0.5 truncate text-[10px] text-slate-400">
                        {new Date(slot.data.savedAt).toLocaleString()}
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {started && (
                      <button
                        onClick={() => handleSaveSlot(slot.slotId)}
                        className="cursor-pointer rounded-lg bg-sky-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-sky-400"
                      >
                        Guardar
                      </button>
                    )}
                    {slot.data && (
                      <button
                        onClick={() => handleLoadSlot(slot.slotId)}
                        className="cursor-pointer rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-100 hover:bg-slate-700"
                      >
                        Cargar
                      </button>
                    )}
                    {slot.data && (
                      <button
                        onClick={() => handleDeleteSlot(slot.slotId)}
                        className="cursor-pointer rounded-lg border border-rose-500/40 bg-rose-950/60 px-2 py-1 text-[11px] text-rose-200 hover:bg-rose-900/70"
                      >
                        Borrar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {showInventory && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-6 backdrop-blur-sm">
          <div className="flex max-h-[75vh] w-full max-w-md flex-col rounded-2xl border border-amber-400/35 bg-slate-900 p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-amber-300">Mochila ({totalItemCount})</h2>
              <button
                type="button"
                onClick={() => setShowInventory(false)}
                className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
              >
                Cerrar
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto pr-1 text-xs">
              {ownedItems.length === 0 ? (
                <div className="py-6 text-center text-slate-400">Tu mochila está vacía.</div>
              ) : (
                ownedItems.map(({ id, qty, def }) => {
                  const canUse = Boolean(
                    def && (def.kind === "consumable" || (def.statEffects?.length ?? 0) > 0)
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
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-semibold text-slate-100">
                            {def?.name ?? id}
                          </span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-medium text-amber-200">
                            {kindLabel}
                          </span>
                          <span className="font-mono text-[10px] text-amber-300">×{qty}</span>
                        </div>
                        {def?.description && (
                          <p className="mt-0.5 text-[10.5px] text-slate-400">{def.description}</p>
                        )}
                      </div>
                      {canUse && (
                        <button
                          type="button"
                          onClick={() => engineRef.current?.useInventoryItem(id)}
                          className="cursor-pointer rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-300"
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
    </div>
  );
};
