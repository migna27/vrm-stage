import React, { useEffect, useState } from "react";
import { FastForward, History, X } from "lucide-react";
import type { ControllerMode, DialogueChoice, ScreenFadeMode } from "@vrmstage/project-schema";
import type { BacklogEntry, DialogueDisplayState } from "@vrmstage/engine-core";

interface Props {
  dialogue: DialogueDisplayState;
  backlog: BacklogEntry[];
  screenFade: ScreenFadeMode;
  videoOverlay: { active: boolean; url?: string };
  controllerMode: ControllerMode;
  onAdvance: () => void;
  onChoose: (choice: DialogueChoice) => void;
  onTalkingChange: (speakerId: string | undefined, talking: boolean) => void;
  onReturnToStage?: () => void;
}

export const VisualNovelOverlay: React.FC<Props> = ({
  dialogue,
  backlog,
  screenFade,
  videoOverlay,
  controllerMode,
  onAdvance,
  onChoose,
  onTalkingChange,
  onReturnToStage
}) => {
  const [visibleChars, setVisibleChars] = useState(0);
  const [autoMode, setAutoMode] = useState(false);
  const [showBacklog, setShowBacklog] = useState(false);

  const isTyping = dialogue.active && visibleChars < dialogue.text.length;

  useEffect(() => {
    setVisibleChars(dialogue.choices.length > 0 ? dialogue.text.length : 0);
  }, [dialogue.text, dialogue.active, dialogue.choices.length]);

  useEffect(() => {
    if (!dialogue.active || dialogue.choices.length > 0) {
      onTalkingChange(undefined, false);
      return;
    }
    if (visibleChars >= dialogue.text.length) {
      onTalkingChange(undefined, false);
      if (autoMode && !dialogue.isCinematicLine) {
        const t = setTimeout(() => onAdvance(), 1700);
        return () => clearTimeout(t);
      }
      return;
    }
    onTalkingChange(dialogue.speakerId, true);
    const timer = setTimeout(() => {
      setVisibleChars((c) => Math.min(dialogue.text.length, c + 2));
    }, 24);
    return () => clearTimeout(timer);
  }, [
    dialogue.active,
    dialogue.text,
    dialogue.speakerId,
    dialogue.choices.length,
    dialogue.isCinematicLine,
    visibleChars,
    autoMode,
    onAdvance,
    onTalkingChange
  ]);

  const handleBoxClick = () => {
    if (dialogue.choices.length > 0 || dialogue.isCinematicLine) return;
    if (isTyping) {
      setVisibleChars(dialogue.text.length);
    } else {
      onAdvance();
    }
  };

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

      {/* 3rd-Person Controls HUD */}
      {controllerMode === "third_person" && (
        <div className="pointer-events-auto m-3 flex items-center gap-3 self-start rounded-xl border border-sky-400/30 bg-slate-950/80 px-3.5 py-2 text-xs text-slate-100 backdrop-blur-md">
          <span className="font-semibold text-sky-300">Modo 3ª Persona</span>
          <span className="text-slate-300">WASD / Flechas: Caminar · Shift: Correr · Espacio: Saltar · Mouse: Girar Cámara</span>
          {onReturnToStage && (
            <button className="studio-btn py-1 text-[11px]" onClick={onReturnToStage}>
              Volver a Escenario VN
            </button>
          )}
        </div>
      )}

      <div className="flex-1" />

      {/* Choice Buttons */}
      {dialogue.active && dialogue.choices.length > 0 && (
        <div className="pointer-events-auto mx-auto mb-4 flex w-full max-w-xl flex-col gap-2 px-4">
          {dialogue.choices.map((ch) => (
            <button
              key={ch.id}
              onClick={() => onChoose(ch)}
              className="rounded-xl border border-sky-400/50 bg-slate-950/85 px-5 py-3 text-left text-sm font-medium text-slate-100 shadow-lg backdrop-blur-md transition hover:border-sky-300 hover:bg-sky-500/20 cursor-pointer"
            >
              ▸ {ch.label}
            </button>
          ))}
        </div>
      )}

      {/* Visual Novel Dialogue Box */}
      {dialogue.active && (
        <div className="pointer-events-auto mx-auto mb-5 w-full max-w-3xl px-4">
          <div
            onClick={handleBoxClick}
            className="relative cursor-pointer rounded-2xl border border-slate-600/50 bg-slate-950/82 p-5 shadow-2xl backdrop-blur-md"
          >
            {dialogue.speakerName && (
              <div className="absolute -top-4 left-5 rounded-lg border border-sky-400/50 bg-gradient-to-r from-sky-500 to-indigo-500 px-3.5 py-1 text-xs font-bold tracking-wide text-slate-950 shadow">
                {dialogue.speakerName}
              </div>
            )}

            <div className="min-h-[3.2rem] pt-1 text-sm leading-relaxed text-slate-100">
              {dialogue.text.slice(0, visibleChars)}
              {isTyping && <span className="ml-0.5 inline-block animate-pulse text-sky-400">▍</span>}
            </div>

            {!dialogue.isCinematicLine && dialogue.choices.length === 0 && (
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                <div className="flex items-center gap-2">
                  <button
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 transition cursor-pointer ${
                      autoMode ? "bg-sky-500/25 text-sky-300" : "hover:bg-slate-800"
                    }`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setAutoMode((v) => !v);
                    }}
                  >
                    <FastForward className="h-3 w-3" /> Auto {autoMode ? "ON" : "OFF"}
                  </button>
                  <button
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 hover:bg-slate-800 cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowBacklog(true);
                    }}
                  >
                    <History className="h-3 w-3" /> Historial ({backlog.length})
                  </button>
                </div>
                <span className="text-sky-300">
                  {isTyping ? "Clic para completar" : "Clic para continuar ▾"}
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
    </div>
  );
};
