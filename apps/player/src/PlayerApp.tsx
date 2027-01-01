import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  createSampleProject,
  GAME_UI_THEME_STYLES,
  getTextSpeedTiming,
  resolveGameUiConfig,
  type ControllerMode,
  type DialogueChoice,
  type GameTextSpeed,
  type GameUiConfig,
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
  type BattleStateSnapshot,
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
  const optionsDialogRef = useRef<HTMLDialogElement>(null);
  const optionsTitleId = useId();
  const volumesRef = useRef({ bgm: 0.45, sfx: 0.7, touched: false });

  const [title, setTitle] = useState("VRMStage Player");
  const [author, setAuthor] = useState("");
  const [version, setVersion] = useState("0.1.0");
  const [genre, setGenre] = useState<ProjectGenre | undefined>(undefined);
  const [gameUi, setGameUi] = useState<GameUiConfig>(() => resolveGameUiConfig());
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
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
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [textSpeedOverride, setTextSpeedOverride] = useState<GameTextSpeed>("normal");
  const [bgmVolume, setBgmVolume] = useState(0.45);
  const [sfxVolume, setSfxVolume] = useState(0.7);
  const [isFullscreen, setIsFullscreen] = useState(false);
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
  const [equippedItems, setEquippedItems] = useState<string[]>([]);
  const [battleState, setBattleState] = useState<BattleStateSnapshot | null>(null);
  const [battleMenu, setBattleMenu] = useState<"main" | "skills" | "items">("main");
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
    const dialog = optionsDialogRef.current;
    if (!dialog) return;
    if (optionsOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [optionsOpen]);

  // Light-dismiss fallback for <dialog closedby="any">
  useEffect(() => {
    const dialog = optionsDialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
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
      engine.events.on("activeSceneChanged", () => {
        if (volumesRef.current.touched) {
          engine.setAudioVolumes(volumesRef.current.bgm, volumesRef.current.sfx);
        }
      }),
      engine.events.on("questsChanged", (nextQuests) => setQuests(nextQuests)),
      engine.events.on("variablesChanged", (nextVars) => setVariables(nextVars)),
      engine.events.on("inventoryChanged", (nextInv) => setInventory(nextInv)),
      engine.events.on("equippedItemsChanged", (nextEq) => setEquippedItems(nextEq)),
      engine.events.on("battleState", (nextBattle) => setBattleState(nextBattle)),
      engine.events.on("nearbyTriggerChanged", (nextNearby) => setNearbyTrigger(nextNearby)),
      engine.events.on("gameNotification", (notif) => {
        setNotifications((prev) => [...prev.slice(-3), notif]);
        setTimeout(() => {
          setNotifications((prev) => prev.filter((item) => item.id !== notif.id));
        }, 3200);
      })
    ];

    const applyProject = (proj: VRMStageProject) => {
      loadedProjectRef.current = proj;
      const resolvedUi = resolveGameUiConfig(proj.gameUi, proj.meta.genre);
      setTitle(proj.meta.title);
      setAuthor(proj.meta.author);
      setVersion(proj.meta.version);
      setGenre(proj.meta.genre);
      setGameUi(resolvedUi);
      setTextSpeedOverride(resolvedUi.textSpeed);
      const coverAsset = resolvedUi.titleCoverAssetId
        ? proj.assets.find((a) => a.id === resolvedUi.titleCoverAssetId)
        : undefined;
      setCoverUrl(coverAsset?.url ?? null);
      setItems(proj.items ?? []);
      const activeScene =
        proj.scenes.find((s) => s.id === proj.activeSceneId) ?? proj.scenes[0];
      const has3p = Boolean(activeScene?.characters.some((c) => c.controllerMode === "third_person"));
      setHasThirdPersonPlayer(has3p);
      setMode(has3p ? "third_person" : "vn_stage");
      document.title = proj.meta.title;
      engine.syncProject(proj, true);
      const audioState = engine.getAudioState();
      volumesRef.current = { bgm: audioState.bgmVolume, sfx: audioState.sfxVolume, touched: false };
      setBgmVolume(audioState.bgmVolume);
      setSfxVolume(audioState.sfxVolume);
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

  const speed = getTextSpeedTiming(textSpeedOverride);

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
        const t = setTimeout(() => engineRef.current?.advanceDialogue(), speed.autoDelayMs);
        return () => clearTimeout(t);
      }
      return;
    }
    if (speed.intervalMs === 0) {
      setVisibleChars(dialogue.text.length);
      return;
    }
    engineRef.current?.setTalking(dialogue.speakerId, true);
    const t = setTimeout(() => {
      if (!dialogue.hasVoiceClip) {
        engineRef.current?.playVoiceBlip(dialogue.speakerName);
      }
      setVisibleChars((c) => Math.min(dialogue.text.length, c + speed.charsPerTick));
    }, speed.intervalMs);
    return () => clearTimeout(t);
  }, [dialogue, visibleChars, autoMode, skipMode, speed.autoDelayMs, speed.charsPerTick, speed.intervalMs]);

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

  const handleVolumeChange = (nextBgm: number, nextSfx: number) => {
    volumesRef.current = { bgm: nextBgm, sfx: nextSfx, touched: true };
    setBgmVolume(nextBgm);
    setSfxVolume(nextSfx);
    engineRef.current?.setAudioVolumes(nextBgm, nextSfx);
  };

  const handleToggleFullscreen = () => {
    if (typeof document === "undefined" || !document.fullscreenEnabled) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  const handleReturnToTitle = () => {
    engineRef.current?.stopPlayback();
    setOptionsOpen(false);
    setStarted(false);
    setShowBacklog(false);
    setShowInventory(false);
    setSavesModalOpen(false);
    setDialogue({ active: false, speakerName: "", text: "", choices: [] });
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
    if (!battleState?.active || battleState.phase !== "player_turn") {
      setBattleMenu("main");
    }
  }, [battleState?.active, battleState?.phase, battleState?.turn]);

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
        } else if (savesModalOpen) {
          e.preventDefault();
          setSavesModalOpen(false);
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

      if (started && battleState?.active) {
        if (battleState.phase === "player_turn") {
          if (e.key === "1") {
            e.preventDefault();
            engineRef.current?.battleAttack();
          } else if (e.key === "2") {
            e.preventDefault();
            engineRef.current?.battleDefend();
          }
        } else if (
          (battleState.phase === "victory" ||
            battleState.phase === "defeat" ||
            battleState.phase === "fled") &&
          (e.key === "Enter" || e.key === " ")
        ) {
          e.preventDefault();
          engineRef.current?.closeBattle();
        }
        return;
      }

      if (!started || !dialogue.active || showBacklog || savesModalOpen || showInventory || optionsOpen) {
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
  }, [battleMenu, battleState, dialogue, handleAdvance, handleChoose, optionsOpen, savesModalOpen, showBacklog, showInventory, started]);

  const hasAnySave = saveSlots.some((s) => s.data !== null);
  const trackedQuests = quests.filter((q) => q.status === "active" || q.status === "completed");
  const isTyping = dialogue.active && visibleChars < dialogue.text.length;
  const theme = GAME_UI_THEME_STYLES[gameUi.themePreset];
  const isRpgStart = genre === "rpg_3d" || (hasThirdPersonPlayer && genre !== "vn_3d");
  const genreLabel = isRpgStart ? "RPG 3D" : genre === "vn_3d" ? "Novela Visual 3D" : "Proyecto 3D";
  const startButtonText =
    gameUi.startButtonLabel?.trim() || (isRpgStart ? "Iniciar Aventura" : "Iniciar Historia");
  const canFullscreen = typeof document !== "undefined" && Boolean(document.fullscreenEnabled);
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
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center overflow-hidden">
          {coverUrl ? (
            <>
              <img
                src={coverUrl}
                alt={`Portada de ${title}`}
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-[1px]" />
            </>
          ) : (
            <div
              className="absolute inset-0 backdrop-blur-[2px]"
              style={{ background: theme.titleBackdrop }}
            />
          )}

          <div className="relative z-10 flex max-w-xl flex-col items-center gap-3 px-6 text-center">
            <span
              className="rounded-full border px-3 py-0.5 text-[10.5px] font-semibold tracking-widest uppercase backdrop-blur"
              style={{
                borderColor: theme.borderColor,
                color: theme.mutedTextColor,
                backgroundColor: `rgba(${theme.panelBgRgb}, 0.72)`
              }}
            >
              {genreLabel}
            </span>
            <h1
              className="text-4xl font-extrabold tracking-tight drop-shadow-lg sm:text-5xl"
              style={{ color: theme.textColor }}
            >
              {title}
            </h1>
            {gameUi.titleSubtitle && (
              <p className="text-sm font-medium sm:text-base" style={{ color: theme.mutedTextColor }}>
                {gameUi.titleSubtitle}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleStart}
                style={{ backgroundColor: gameUi.accentColor }}
                className="cursor-pointer rounded-xl px-6 py-2.5 text-sm font-bold text-[#0b1120] shadow-lg transition hover:brightness-110"
              >
                ▶ {startButtonText}
              </button>
              {hasAnySave && (
                <button
                  type="button"
                  onClick={() => {
                    refreshSaves();
                    setSavesModalOpen(true);
                  }}
                  style={{
                    borderColor: theme.borderColor,
                    color: theme.textColor,
                    backgroundColor: `rgba(${theme.panelBgRgb}, 0.85)`
                  }}
                  className="cursor-pointer rounded-xl border px-5 py-2.5 text-sm font-semibold shadow-lg backdrop-blur transition hover:brightness-125"
                >
                  Continuar (Cargar Partida)
                </button>
              )}
              <button
                type="button"
                onClick={() => setOptionsOpen(true)}
                style={{
                  borderColor: theme.borderColor,
                  color: theme.textColor,
                  backgroundColor: `rgba(${theme.panelBgRgb}, 0.75)`
                }}
                className="cursor-pointer rounded-xl border px-4 py-2.5 text-sm font-medium shadow-lg backdrop-blur transition hover:brightness-125"
              >
                Opciones
              </button>
            </div>
            {(gameUi.showTitleAuthor ?? true) && (author || version) && (
              <div
                className="mt-3 font-mono text-[11px] opacity-80"
                style={{ color: theme.mutedTextColor }}
              >
                {author}
                {author && version ? " · " : ""}
                {version ? `v${version}` : ""}
              </div>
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
            type="button"
            onClick={() => setOptionsOpen(true)}
            className="cursor-pointer rounded-xl border border-slate-700/80 bg-slate-950/85 px-3 py-1.5 text-xs font-medium text-slate-200 backdrop-blur transition hover:border-sky-400/60 hover:text-sky-200"
          >
            Opciones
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

      {started && nearbyTrigger && !dialogue.active && !battleState?.active && (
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
                onClick={() => engineRef.current?.interactWithNearbyTrigger()}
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
                {nearbyTrigger.locked && <span aria-hidden="true">🔒</span>}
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
          <div className="pointer-events-auto absolute inset-x-0 bottom-20 z-20 flex justify-center px-4 sm:bottom-8">
            <button
              type="button"
              title={nearbyTrigger.locked ? nearbyTrigger.lockedMessage : undefined}
              onClick={() => engineRef.current?.interactWithNearbyTrigger()}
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
              {nearbyTrigger.locked && <span aria-hidden="true">🔒</span>}
              <span>{nearbyTrigger.promptLabel}</span>
            </button>
          </div>
        )
      )}

      {started && mode === "third_person" && touchControlsVisible && !battleState?.active && (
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
        <div className="pointer-events-none absolute right-4 top-4 z-20 w-60 space-y-2 rounded-xl border border-amber-400/35 bg-slate-950/82 p-2.5 text-[11px] shadow-lg backdrop-blur-md">
          <div className="flex items-center justify-between font-semibold text-amber-300">
            <span>Misiones</span>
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
                <div className="flex items-center justify-between gap-1 font-medium text-slate-100">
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
                  <div
                    key={obj.id}
                    className={`flex items-center gap-1.5 text-[10px] ${
                      obj.completed
                        ? "text-emerald-300/75 line-through"
                        : idx === firstOpenIdx
                          ? "font-medium text-slate-100"
                          : "text-slate-400"
                    }`}
                  >
                    <span className="shrink-0">
                      {obj.completed ? "✓" : idx === firstOpenIdx ? "●" : "○"}
                    </span>
                    <span>{obj.label}</span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {notifications.length > 0 && (
        <div className="pointer-events-none absolute left-1/2 top-4 z-30 flex -translate-x-1/2 flex-col items-center gap-1.5">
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
              {n.kind === "item" && <span aria-hidden="true">◆</span>}
              <span>{n.message}</span>
            </div>
          ))}
        </div>
      )}

      {dialogue.active && (
        <div
          className={
            gameUi.dialogueLayout === "cinematic"
              ? "absolute inset-x-0 bottom-0 z-20 flex w-full flex-col gap-3 px-0"
              : gameUi.dialogueLayout === "floating"
                ? "absolute inset-x-0 bottom-8 z-20 mx-auto flex max-w-2xl flex-col gap-3 px-4"
                : "absolute inset-x-0 bottom-5 z-20 mx-auto flex max-w-3xl flex-col gap-3 px-4"
          }
        >
          {dialogue.choices.length > 0 && (
            <div className="mx-auto flex w-full max-w-xl flex-col gap-2 px-4">
              {dialogue.choices.map((ch, idx) => (
                <button
                  key={ch.id}
                  onClick={() => handleChoose(ch)}
                  style={{
                    backgroundColor: `rgba(${theme.panelBgRgb}, ${gameUi.dialogueOpacity})`,
                    borderColor: gameUi.accentColor,
                    color: theme.textColor
                  }}
                  className="cursor-pointer rounded-xl border px-5 py-3 text-left text-sm font-medium backdrop-blur transition hover:brightness-125"
                >
                  <span
                    className="mr-2 font-mono text-xs"
                    style={{ color: gameUi.accentColor }}
                  >
                    {idx + 1}.
                  </span>
                  ▸ {ch.label}
                </button>
              ))}
            </div>
          )}

          <div
            onClick={handleAdvance}
            style={{
              backgroundColor: `rgba(${theme.panelBgRgb}, ${gameUi.dialogueOpacity})`,
              borderColor: theme.borderColor,
              color: theme.textColor
            }}
            className={
              gameUi.dialogueLayout === "cinematic"
                ? "relative cursor-pointer rounded-none border border-x-0 border-b-0 px-8 py-5 shadow-2xl backdrop-blur-md"
                : gameUi.dialogueLayout === "floating"
                  ? "relative cursor-pointer rounded-2xl border p-5 shadow-[0_16px_48px_rgba(0,0,0,0.6)] backdrop-blur-md"
                  : "relative cursor-pointer rounded-2xl border p-5 shadow-2xl backdrop-blur-md"
            }
          >
            {dialogue.speakerName && (
              <div
                style={{ backgroundColor: gameUi.accentColor }}
                className="absolute -top-4 left-5 rounded-lg px-3.5 py-1 text-xs font-bold text-[#0b1120] shadow"
              >
                {dialogue.speakerName}
              </div>
            )}
            <p className="min-h-[3rem] pt-1 text-sm leading-relaxed">
              {dialogue.text.slice(0, visibleChars)}
              {isTyping && (
                <span
                  style={{ color: gameUi.accentColor }}
                  className="ml-0.5 inline-block animate-pulse"
                >
                  ▍
                </span>
              )}
            </p>
            {!dialogue.isCinematicLine && dialogue.choices.length === 0 && (
              <div
                style={{ color: theme.mutedTextColor }}
                className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setAutoMode((v) => !v);
                    }}
                    className={`cursor-pointer rounded px-2 py-0.5 transition ${
                      autoMode ? "bg-white/15 font-semibold" : "hover:bg-white/10"
                    }`}
                    style={autoMode ? { color: gameUi.accentColor } : undefined}
                  >
                    Auto {autoMode ? "ON" : "OFF"}
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setSkipMode((v) => !v);
                    }}
                    className={`cursor-pointer rounded px-2 py-0.5 transition ${
                      skipMode ? "bg-amber-500/25 text-amber-300" : "hover:bg-white/10"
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
                    className="cursor-pointer rounded px-2 py-0.5 transition hover:bg-white/10"
                  >
                    Historial ({backlog.length})
                  </button>
                </div>
                <span style={{ color: gameUi.accentColor }}>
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
                  const isEquipped = equippedItems.includes(id);
                  const isEquipment = def?.kind === "equipment";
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
                      {isEquipment && (
                        <button
                          type="button"
                          onClick={() => engineRef.current?.toggleEquipItem(id)}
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

      {started && battleState?.active && (() => {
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
            <div
              className="pointer-events-auto mx-auto w-full max-w-md rounded-2xl border p-3 shadow-2xl backdrop-blur-md"
              style={{
                backgroundColor: `rgba(${theme.panelBgRgb}, 0.9)`,
                borderColor: "rgba(244, 63, 94, 0.55)",
                color: theme.textColor
              }}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="text-rose-200">⚔ {battleState.enemyName}</span>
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

            <div
              className="pointer-events-auto mx-auto w-full max-w-2xl space-y-2.5 rounded-2xl border p-4 shadow-2xl backdrop-blur-md"
              style={{
                backgroundColor: `rgba(${theme.panelBgRgb}, ${Math.max(0.88, gameUi.dialogueOpacity)})`,
                borderColor: theme.borderColor,
                color: theme.textColor
              }}
            >
              <div className="space-y-0.5 rounded-lg bg-slate-950/65 px-3 py-2 text-[11px] leading-snug text-slate-200">
                {battleState.log.slice(-4).map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 font-semibold">
                  <span style={{ color: gameUi.accentColor }}>Nv {battleState.playerLevel}</span>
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
                    onClick={() => engineRef.current?.closeBattle()}
                    style={{ backgroundColor: gameUi.accentColor }}
                    className="cursor-pointer rounded-lg px-4 py-1.5 text-xs font-bold text-[#0b1120] transition hover:brightness-110"
                  >
                    Continuar (Enter)
                  </button>
                </div>
              ) : battleMenu === "skills" ? (
                <div className="flex flex-wrap gap-1.5">
                  {battleState.skills.map((sk) => {
                    const canAfford = battleState.playerMp >= sk.mpCost;
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        disabled={!canAfford}
                        onClick={() => engineRef.current?.battleUseSkill(sk.id)}
                        className="cursor-pointer rounded-lg border border-fuchsia-400/45 bg-fuchsia-950/55 px-3 py-1.5 text-[11px] font-semibold text-fuchsia-100 transition hover:bg-fuchsia-900/70 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        ✦ {sk.name} <span className="font-mono text-[9.5px] text-sky-300">{sk.mpCost} MP</span>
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
              ) : battleMenu === "items" ? (
                <div className="flex flex-wrap gap-1.5">
                  {battleConsumables.length === 0 ? (
                    <span className="py-1 text-[11px] text-slate-400">Sin consumibles disponibles.</span>
                  ) : (
                    battleConsumables.map(({ id, qty, def }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => engineRef.current?.battleUseItem(id)}
                        className="cursor-pointer rounded-lg border border-amber-400/45 bg-amber-950/55 px-3 py-1.5 text-[11px] font-semibold text-amber-100 transition hover:bg-amber-900/70"
                      >
                        ◆ {def?.name ?? id} <span className="font-mono text-[9.5px] text-amber-300">×{qty}</span>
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
                    onClick={() => engineRef.current?.battleAttack()}
                    className="cursor-pointer rounded-lg bg-rose-500 px-3.5 py-2 text-xs font-bold text-white shadow transition hover:bg-rose-400"
                  >
                    ⚔ Atacar (1)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBattleMenu("skills")}
                    className="cursor-pointer rounded-lg border border-fuchsia-400/50 bg-fuchsia-950/60 px-3 py-2 text-xs font-semibold text-fuchsia-100 transition hover:bg-fuchsia-900/75"
                  >
                    ✦ Habilidades
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.battleDefend()}
                    className="cursor-pointer rounded-lg border border-sky-400/50 bg-sky-950/60 px-3 py-2 text-xs font-semibold text-sky-100 transition hover:bg-sky-900/75"
                  >
                    🛡 Defender (2)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBattleMenu("items")}
                    className="cursor-pointer rounded-lg border border-amber-400/50 bg-amber-950/60 px-3 py-2 text-xs font-semibold text-amber-100 transition hover:bg-amber-900/75"
                  >
                    ◆ Mochila
                  </button>
                  {battleState.canFlee && (
                    <button
                      type="button"
                      onClick={() => engineRef.current?.battleFlee()}
                      className="cursor-pointer rounded-lg border border-slate-600 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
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

      {/* Native Options Modal */}
      <dialog
        ref={optionsDialogRef}
        aria-labelledby={optionsTitleId}
        onClose={() => setOptionsOpen(false)}
        {...({ closedby: "any" } as Record<string, string>)}
        className="m-auto w-[min(420px,calc(100vw-2rem))] rounded-2xl border border-slate-700 bg-slate-950 p-5 text-slate-100 shadow-2xl"
      >
        <div className="space-y-4" style={{ accentColor: gameUi.accentColor }}>
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <h1 id={optionsTitleId} className="text-sm font-bold" style={{ color: gameUi.accentColor }}>
              Opciones
            </h1>
            <button
              type="button"
              onClick={() => optionsDialogRef.current?.close()}
              className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
            >
              Cerrar
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <label className="block space-y-1 text-slate-300">
              <span>Velocidad de texto</span>
              <select
                value={textSpeedOverride}
                onChange={(e) => setTextSpeedOverride(e.target.value as GameTextSpeed)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100 outline-none focus:border-sky-400"
              >
                <option value="slow">Lenta</option>
                <option value="normal">Normal</option>
                <option value="fast">Rápida</option>
                <option value="instant">Instantánea</option>
              </select>
            </label>

            <label className="block space-y-1 text-slate-300">
              <div className="flex justify-between">
                <span>Volumen Música (BGM)</span>
                <span className="font-mono text-[11px] tabular-nums">
                  {Math.round(bgmVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={bgmVolume}
                onChange={(e) => handleVolumeChange(parseFloat(e.target.value), sfxVolume)}
                className="w-full cursor-pointer"
              />
            </label>

            <label className="block space-y-1 text-slate-300">
              <div className="flex justify-between">
                <span>Volumen Efectos / Voces (SFX)</span>
                <span className="font-mono text-[11px] tabular-nums">
                  {Math.round(sfxVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={sfxVolume}
                onChange={(e) => handleVolumeChange(bgmVolume, parseFloat(e.target.value))}
                className="w-full cursor-pointer"
              />
            </label>

            <label className="flex cursor-pointer items-center gap-2 pt-1 text-slate-200">
              <input
                type="checkbox"
                checked={audioMuted}
                onChange={handleToggleAudio}
              />
              <span>Silenciar todo</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
            {canFullscreen && (
              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="cursor-pointer rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                {isFullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
              </button>
            )}
            {started && (
              <button
                type="button"
                onClick={handleReturnToTitle}
                className="ml-auto cursor-pointer rounded-lg border border-rose-500/45 bg-rose-950/60 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/70"
              >
                Volver al Título
              </button>
            )}
          </div>
        </div>
      </dialog>
    </div>
  );
};
