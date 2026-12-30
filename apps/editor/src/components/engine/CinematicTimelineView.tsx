import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Clapperboard,
  Clock,
  MessageSquare,
  Play,
  Plus,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  User
} from "lucide-react";
import type { CinematicStep } from "@vrmstage/project-schema";
import { computeCinematicTimeline, type CinematicTrackId } from "@vrmstage/engine-core";
import { useProjectStore } from "../../store/useProjectStore";
import { useEngine } from "../../context/EngineContext";

const TRACKS: {
  id: CinematicTrackId;
  label: string;
  icon: React.ReactNode;
  clipClass: string;
  activeClass: string;
}[] = [
  {
    id: "camera",
    label: "Cámara",
    icon: <Camera className="h-3 w-3 text-sky-400" aria-hidden="true" />,
    clipClass: "border-sky-500/45 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30",
    activeClass: "ring-1 ring-sky-300 bg-sky-500/35 border-sky-300"
  },
  {
    id: "animation",
    label: "Animación",
    icon: <User className="h-3 w-3 text-emerald-400" aria-hidden="true" />,
    clipClass: "border-emerald-500/45 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30",
    activeClass: "ring-1 ring-emerald-300 bg-emerald-500/35 border-emerald-300"
  },
  {
    id: "dialogue",
    label: "Diálogo",
    icon: <MessageSquare className="h-3 w-3 text-indigo-400" aria-hidden="true" />,
    clipClass: "border-indigo-500/45 bg-indigo-500/20 text-indigo-100 hover:bg-indigo-500/30",
    activeClass: "ring-1 ring-indigo-300 bg-indigo-500/35 border-indigo-300"
  },
  {
    id: "effect",
    label: "FX / Luz",
    icon: <Sparkles className="h-3 w-3 text-amber-400" aria-hidden="true" />,
    clipClass: "border-amber-500/45 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30",
    activeClass: "ring-1 ring-amber-300 bg-amber-500/35 border-amber-300"
  },
  {
    id: "other",
    label: "Otros",
    icon: <Clock className="h-3 w-3 text-slate-400" aria-hidden="true" />,
    clipClass: "border-slate-500/45 bg-slate-700/40 text-slate-100 hover:bg-slate-600/50",
    activeClass: "ring-1 ring-slate-300 bg-slate-600/60 border-slate-300"
  }
];

export const CinematicTimelineView: React.FC = () => {
  const {
    project,
    selectedCinematicId,
    selectedCinematicStepId,
    setSelectedCinematicId,
    setSelectedCinematicStepId,
    addCinematicChain,
    updateCinematic,
    addCinematicStep,
    setStatusMessage
  } = useProjectStore();
  const {
    cinematicPlayback,
    playCinematic,
    stopPlayback,
    captureCameraShot,
    applyCameraShot
  } = useEngine();

  const [pxPerSec, setPxPerSec] = useState(72);

  const activeScene =
    project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  const characters = activeScene?.characters ?? [];
  const defaultCharId = characters[0]?.id ?? "hana";
  const chain =
    project.cinematics.find((c) => c.id === selectedCinematicId) ?? project.cinematics[0];

  const timeline = useMemo(
    () => (chain ? computeCinematicTimeline(chain) : { totalDuration: 0, spans: [] }),
    [chain]
  );

  const selectedSpan = useMemo(
    () => timeline.spans.find((s) => s.step.id === selectedCinematicStepId) ?? null,
    [selectedCinematicStepId, timeline.spans]
  );

  if (!chain) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 py-4 text-center text-slate-400">
        <Clapperboard className="h-5 w-5 text-slate-500" aria-hidden="true" />
        <p className="text-[11px]">No hay secuencias cinemáticas en este proyecto.</p>
        <button
          type="button"
          onClick={() => {
            addCinematicChain("Intro Cinemática");
            setStatusMessage("Nueva secuencia cinemática creada.");
          }}
          className="inline-flex cursor-pointer items-center gap-1 rounded bg-sky-500/20 px-2.5 py-1 text-[10.5px] font-semibold text-sky-200 ring-1 ring-sky-400/40 hover:bg-sky-500/30"
        >
          <Plus className="h-3 w-3" aria-hidden="true" />
          Crear primera cinemática
        </button>
      </div>
    );
  }

  const isChainPlaying = Boolean(
    cinematicPlayback?.active && cinematicPlayback.cinematicId === chain.id
  );
  const totalSecAxis = Math.max(6, Math.ceil(timeline.totalDuration) + 1);
  const laneWidth = totalSecAxis * pxPerSec;
  const elapsedDisplay = isChainPlaying ? cinematicPlayback?.elapsedSec ?? 0 : 0;

  const createQuickStep = (type: CinematicStep["type"]) => {
    const id = `step_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 4)}`;
    let step: CinematicStep;
    if (type === "camera") {
      const captured = captureCameraShot();
      step = {
        id,
        label: captured ? "Cámara actual" : "Plano Medio",
        type: "camera",
        durationSec: 1.2,
        camera: captured ?? { preset: "medium", targetCharacterId: defaultCharId },
        easing: "easeInOut"
      };
    } else if (type === "animation") {
      step = {
        id,
        label: "Animación",
        type: "animation",
        durationSec: 1.4,
        characterId: defaultCharId,
        animation: "wave",
        expression: "happy"
      };
    } else if (type === "dialogue") {
      step = {
        id,
        label: "Diálogo",
        type: "dialogue",
        durationSec: 2.0,
        speaker: characters[0]?.name ?? "Personaje",
        text: "Nueva línea cinematográfica..."
      };
    } else if (type === "effect") {
      step = {
        id,
        label: "Efecto / Luz",
        type: "effect",
        durationSec: 0.8,
        sceneParticles: "sakura",
        cameraShake: 0.12
      };
    } else {
      step = {
        id,
        label: "Pausa",
        type: "wait",
        durationSec: 1.0
      };
    }
    addCinematicStep(chain.id, step);
    setSelectedCinematicStepId(step.id);
    setStatusMessage(`Clip añadido al timeline: ${step.label}`);
  };

  const updateStep = (stepId: string, patch: Partial<CinematicStep>) => {
    updateCinematic(chain.id, (c) => ({
      ...c,
      steps: c.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s))
    }));
  };

  const moveStep = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= chain.steps.length) return;
    updateCinematic(chain.id, (c) => {
      const next = [...c.steps];
      const [item] = next.splice(index, 1);
      next.splice(nextIdx, 0, item);
      return { ...c, steps: next };
    });
  };

  const removeStep = (stepId: string) => {
    updateCinematic(chain.id, (c) => ({
      ...c,
      steps: c.steps.filter((s) => s.id !== stepId)
    }));
    if (selectedCinematicStepId === stepId) {
      setSelectedCinematicStepId(null);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5">
      {/* Control strip */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 rounded border border-[#222938] bg-[#131823] px-2 py-1">
        <div className="flex flex-wrap items-center gap-1">
          <select
            aria-label="Seleccionar secuencia cinemática"
            value={chain.id}
            onChange={(e) => setSelectedCinematicId(e.target.value)}
            className="studio-input w-40 py-0.5 text-[10.5px]"
          >
            {project.cinematics.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.steps.length})
              </option>
            ))}
          </select>

          <button
            type="button"
            title="Crear nueva secuencia cinemática"
            onClick={() => {
              addCinematicChain();
              setStatusMessage("Nueva secuencia cinemática creada.");
            }}
            className="engine-tool-btn px-1.5 py-0.5 text-[10px] text-sky-300"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            <span>Nueva</span>
          </button>

          <span role="separator" aria-orientation="vertical" className="engine-divider mx-0.5" />

          {isChainPlaying ? (
            <button
              type="button"
              onClick={stopPlayback}
              className="inline-flex cursor-pointer items-center gap-1 rounded bg-rose-500/25 px-2 py-0.5 text-[10px] font-semibold text-rose-200 ring-1 ring-rose-400/50 hover:bg-rose-500/35"
            >
              <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
              <span>Detener</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={chain.steps.length === 0}
                onClick={() => playCinematic(chain.id, 0)}
                className="inline-flex cursor-pointer items-center gap-1 rounded bg-sky-500/90 px-2 py-0.5 text-[10px] font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
              >
                <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                <span>Reproducir</span>
              </button>
              {selectedSpan && (
                <button
                  type="button"
                  onClick={() => playCinematic(chain.id, selectedSpan.index)}
                  title={`Reproducir desde el paso ${selectedSpan.index + 1}`}
                  className="inline-flex cursor-pointer items-center gap-1 rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-200 ring-1 ring-amber-400/40 hover:bg-amber-400/30"
                >
                  <SkipForward className="h-3 w-3" aria-hidden="true" />
                  <span>Desde clip</span>
                </button>
              )}
            </>
          )}

          <span role="separator" aria-orientation="vertical" className="engine-divider mx-0.5" />

          <button
            type="button"
            onClick={() => createQuickStep("camera")}
            title="Añadir clip de cámara usando la vista actual del viewport"
            className="engine-tool-btn px-1.5 py-0.5 text-[10px] text-sky-300"
          >
            + Cámara actual
          </button>
          <button
            type="button"
            onClick={() => createQuickStep("animation")}
            className="engine-tool-btn px-1.5 py-0.5 text-[10px] text-emerald-300"
          >
            + Anim
          </button>
          <button
            type="button"
            onClick={() => createQuickStep("dialogue")}
            className="engine-tool-btn px-1.5 py-0.5 text-[10px] text-indigo-300"
          >
            + Diálogo
          </button>
          <button
            type="button"
            onClick={() => createQuickStep("effect")}
            className="engine-tool-btn px-1.5 py-0.5 text-[10px] text-amber-300"
          >
            + FX
          </button>
          <button
            type="button"
            onClick={() => createQuickStep("wait")}
            className="engine-tool-btn px-1.5 py-0.5 text-[10px] text-slate-300"
          >
            + Pausa
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] text-slate-300 tabular-nums">
            <strong className={isChainPlaying ? "text-amber-300" : "text-slate-100"}>
              {elapsedDisplay.toFixed(1)}s
            </strong>{" "}
            / {timeline.totalDuration.toFixed(1)}s
          </span>
          <label className="hidden items-center gap-1 text-[9.5px] text-slate-400 sm:flex">
            <span>Zoom</span>
            <input
              type="range"
              min={45}
              max={120}
              step={5}
              value={pxPerSec}
              onChange={(e) => setPxPerSec(parseInt(e.target.value, 10))}
              className="w-16 cursor-pointer accent-sky-400"
            />
          </label>
        </div>
      </div>

      {/* Multi-track timeline grid */}
      <div className="flex min-h-0 flex-1 overflow-auto rounded border border-[#222938] bg-[#0b0e15]">
        {/* Fixed track headers */}
        <div className="sticky left-0 z-20 flex w-24 shrink-0 flex-col border-r border-[#222938] bg-[#121722]">
          <div className="flex h-5 shrink-0 items-center border-b border-[#222938] px-2 text-[9px] font-semibold tracking-wider text-slate-500 uppercase">
            Pista
          </div>
          {TRACKS.map((track) => (
            <div
              key={track.id}
              className="flex h-6 shrink-0 items-center gap-1.5 border-b border-[#1b2230] px-2 text-[10px] font-medium text-slate-300"
            >
              {track.icon}
              <span className="truncate">{track.label}</span>
            </div>
          ))}
        </div>

        {/* Scrollable ruler + tracks */}
        <div className="relative flex-1" style={{ minWidth: laneWidth }}>
          {/* Ruler */}
          <div className="sticky top-0 z-10 flex h-5 border-b border-[#222938] bg-[#101520]">
            {Array.from({ length: totalSecAxis + 1 }).map((_, sec) => (
              <div
                key={sec}
                className="pointer-events-none absolute top-0 bottom-0 border-l border-[#252d3e] pl-1 font-mono text-[9px] text-slate-500 tabular-nums"
                style={{ left: sec * pxPerSec }}
              >
                {sec}s
              </div>
            ))}
          </div>

          {/* Lanes */}
          <div className="relative">
            {/* Subtle vertical grid lines */}
            {Array.from({ length: totalSecAxis + 1 }).map((_, sec) => (
              <div
                key={`grid_${sec}`}
                className="pointer-events-none absolute top-0 bottom-0 border-l border-[#161c28]"
                style={{ left: sec * pxPerSec }}
              />
            ))}

            {TRACKS.map((track) => {
              const trackSpans = timeline.spans.filter((s) => s.track === track.id);
              return (
                <div
                  key={track.id}
                  className="relative h-6 border-b border-[#1b2230]"
                >
                  {trackSpans.map((span) => {
                    const isSelected = span.step.id === selectedCinematicStepId;
                    const isActiveStep =
                      isChainPlaying && cinematicPlayback?.stepIndex === span.index;
                    return (
                      <button
                        key={span.step.id}
                        type="button"
                        onClick={() => setSelectedCinematicStepId(span.step.id)}
                        onDoubleClick={() => {
                          if (span.step.type === "camera" && span.step.camera) {
                            applyCameraShot(span.step.camera, 0.45);
                            setStatusMessage(`Vista previa: ${span.step.label}`);
                          }
                        }}
                        title={`${span.index + 1}. ${span.step.label} (${span.startSec.toFixed(1)}s–${span.endSec.toFixed(1)}s)${
                          span.step.parallel ? " · paralelo" : ""
                        }${span.step.type === "camera" ? " · Doble clic para previsualizar cámara" : ""}`}
                        style={{
                          left: span.startSec * pxPerSec,
                          width: Math.max(26, span.durationSec * pxPerSec - 2)
                        }}
                        className={`absolute top-0.5 bottom-0.5 flex cursor-pointer items-center gap-1 overflow-hidden rounded border px-1.5 text-left text-[9.5px] font-medium transition ${
                          track.clipClass
                        } ${isSelected ? track.activeClass : ""} ${
                          isActiveStep ? "ring-2 ring-amber-300" : ""
                        }`}
                      >
                        <span className="shrink-0 font-mono text-[8.5px] opacity-75">
                          {span.index + 1}
                        </span>
                        <span className="truncate">{span.step.label}</span>
                        {span.step.parallel && (
                          <span className="ml-auto shrink-0 font-mono text-[8px] text-amber-200">
                            ∥
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}

            {/* Live playhead */}
            {isChainPlaying && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]"
                style={{ left: (cinematicPlayback?.elapsedSec ?? 0) * pxPerSec }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Inline selected clip editor */}
      {selectedSpan && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 rounded border border-[#252d3e] bg-[#131823] px-2 py-1 text-[10px]">
          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-sky-300">
            #{selectedSpan.index + 1} {selectedSpan.step.type}
          </span>
          <input
            type="text"
            aria-label="Etiqueta del clip"
            value={selectedSpan.step.label}
            onChange={(e) => updateStep(selectedSpan.step.id, { label: e.target.value })}
            className="studio-input w-36 py-0.5 text-[10px]"
          />
          <label className="flex items-center gap-1 text-slate-400">
            <span>Dur.</span>
            <input
              type="number"
              min={0.1}
              max={30}
              step={0.1}
              value={selectedSpan.step.durationSec}
              onChange={(e) =>
                updateStep(selectedSpan.step.id, {
                  durationSec: Math.max(0.1, Number(e.target.value) || 0.5)
                })
              }
              className="studio-input w-14 py-0.5 text-right font-mono text-[10px]"
            />
            <span>s</span>
          </label>
          <label className="flex cursor-pointer items-center gap-1 text-slate-300">
            <input
              type="checkbox"
              checked={Boolean(selectedSpan.step.parallel)}
              onChange={(e) => updateStep(selectedSpan.step.id, { parallel: e.target.checked })}
              className="accent-sky-400"
            />
            <span>Paralelo</span>
          </label>

          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              title="Mover clip antes"
              disabled={selectedSpan.index === 0}
              onClick={() => moveStep(selectedSpan.index, -1)}
              className="engine-tool-btn p-1"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              title="Mover clip después"
              disabled={selectedSpan.index >= chain.steps.length - 1}
              onClick={() => moveStep(selectedSpan.index, 1)}
              className="engine-tool-btn p-1"
            >
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
            {selectedSpan.step.type === "camera" && (
              <button
                type="button"
                title="Sobrescribir con la cámara actual del viewport"
                onClick={() => {
                  const shot = captureCameraShot();
                  if (shot) {
                    updateStep(selectedSpan.step.id, { camera: shot });
                    setStatusMessage("Cámara actual capturada en el clip.");
                  }
                }}
                className="engine-tool-btn px-1.5 py-0.5 text-[10px] text-sky-300"
              >
                <Camera className="h-3 w-3" aria-hidden="true" />
                <span>Capturar cámara</span>
              </button>
            )}
            <button
              type="button"
              title="Reproducir cinemática desde este clip"
              onClick={() => playCinematic(chain.id, selectedSpan.index)}
              className="engine-tool-btn px-1.5 py-0.5 text-[10px] text-amber-300"
            >
              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>Desde aquí</span>
            </button>
            <button
              type="button"
              title="Eliminar clip"
              onClick={() => removeStep(selectedSpan.step.id)}
              className="engine-tool-btn p-1 text-slate-400 hover:text-rose-400"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
