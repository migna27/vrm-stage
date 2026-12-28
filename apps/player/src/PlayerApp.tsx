import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  createSampleProject,
  type ControllerMode,
  type DialogueChoice,
  type QuestDefinition,
  type ScreenFadeMode,
  type VRMStageProject
} from "@vrmstage/project-schema";
import {
  VRMStageEngine,
  type DialogueDisplayState,
  type GameNotification
} from "@vrmstage/engine-core";

export const PlayerApp: React.FC = () => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<VRMStageEngine | null>(null);
  const [title, setTitle] = useState("VRMStage Player");
  const [started, setStarted] = useState(false);
  const [dialogue, setDialogue] = useState<DialogueDisplayState>({
    active: false,
    speakerName: "",
    text: "",
    choices: []
  });
  const [visibleChars, setVisibleChars] = useState(0);
  const [screenFade, setScreenFade] = useState<ScreenFadeMode>("none");
  const [videoOverlay, setVideoOverlay] = useState<{ active: boolean; url?: string }>({
    active: false
  });
  const [mode, setMode] = useState<ControllerMode>("vn_stage");
  const [quests, setQuests] = useState<QuestDefinition[]>([]);
  const [notifications, setNotifications] = useState<GameNotification[]>([]);

  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    const engine = new VRMStageEngine(container);
    engineRef.current = engine;

    const unsubs = [
      engine.events.on("dialogueState", (s) => {
        setDialogue(s);
        setVisibleChars(s.choices.length > 0 ? s.text.length : 0);
      }),
      engine.events.on("screenFade", (f) => setScreenFade(f)),
      engine.events.on("videoOverlay", (v) => setVideoOverlay(v)),
      engine.events.on("controllerModeChanged", ({ mode: nextMode }) => setMode(nextMode)),
      engine.events.on("questsChanged", (nextQuests) => setQuests(nextQuests)),
      engine.events.on("gameNotification", (notif) => {
        setNotifications((prev) => [...prev.slice(-2), notif]);
        setTimeout(() => {
          setNotifications((prev) => prev.filter((item) => item.id !== notif.id));
        }, 3200);
      })
    ];

    // Try loading exported ./project.vrmproj.json, fallback to built-in sample
    fetch("./project.vrmproj.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("no bundled project"))))
      .then((proj: VRMStageProject) => {
        setTitle(proj.meta.title);
        document.title = proj.meta.title;
        engine.syncProject(proj, true);
      })
      .catch(() => {
        const sample = createSampleProject();
        setTitle(sample.meta.title);
        document.title = sample.meta.title;
        engine.syncProject(sample, true);
      });

    return () => {
      unsubs.forEach((u) => u());
      engine.dispose();
    };
  }, []);

  useEffect(() => {
    if (!dialogue.active || dialogue.choices.length > 0) {
      engineRef.current?.setTalking(undefined, false);
      return;
    }
    if (visibleChars >= dialogue.text.length) {
      engineRef.current?.setTalking(undefined, false);
      return;
    }
    engineRef.current?.setTalking(dialogue.speakerId, true);
    const t = setTimeout(() => setVisibleChars((c) => Math.min(dialogue.text.length, c + 2)), 24);
    return () => clearTimeout(t);
  }, [dialogue, visibleChars]);

  const handleStart = () => {
    setStarted(true);
    engineRef.current?.resetGameplayState();
    engineRef.current?.setAiSimulationActive(true);
    engineRef.current?.startDialogue();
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
    engineRef.current?.chooseDialogue(choice);
  }, []);

  const trackedQuests = quests.filter((q) => q.status === "active" || q.status === "completed");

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
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/60 backdrop-blur-xs">
          <h1 className="mb-4 text-3xl font-extrabold tracking-tight text-white drop-shadow">{title}</h1>
          <button
            onClick={handleStart}
            className="rounded-xl bg-sky-500 px-6 py-2.5 text-sm font-bold text-slate-950 shadow-lg transition hover:bg-sky-400 cursor-pointer"
          >
            ▶ Iniciar Historia
          </button>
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

      {mode === "third_person" && (
        <div className="absolute left-4 top-4 z-20 flex items-center gap-3 rounded-xl border border-sky-400/30 bg-slate-950/80 px-3.5 py-2 text-xs text-slate-200 backdrop-blur">
          <span>WASD: Caminar · Shift: Correr · Espacio: Saltar</span>
          <button
            onClick={() => {
              engineRef.current?.setControllerMode("vn_stage");
              engineRef.current?.startDialogue();
            }}
            className="rounded bg-sky-500 px-2.5 py-1 font-semibold text-slate-950 cursor-pointer"
          >
            Volver a Historia
          </button>
        </div>
      )}

      {dialogue.active && (
        <div className="absolute inset-x-0 bottom-5 z-20 mx-auto flex max-w-3xl flex-col gap-3 px-4">
          {dialogue.choices.length > 0 && (
            <div className="mx-auto flex w-full max-w-xl flex-col gap-2">
              {dialogue.choices.map((ch) => (
                <button
                  key={ch.id}
                  onClick={() => handleChoose(ch)}
                  className="rounded-xl border border-sky-400/50 bg-slate-950/85 px-5 py-3 text-left text-sm font-medium text-white backdrop-blur transition hover:bg-sky-500/20 cursor-pointer"
                >
                  ▸ {ch.label}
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
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
