import React from "react";
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Clapperboard,
  Play,
  Sparkles,
  Trash2,
  Video
} from "lucide-react";
import type {
  CameraPresetName,
  CinematicStep,
  ExpressionPresetName,
  LightingPresetId,
  SceneParticlePreset
} from "@vrmstage/project-schema";
import { PROCEDURAL_ANIM_LIST } from "@vrmstage/engine-core";
import { useProjectStore } from "../store/useProjectStore";
import { useEngine } from "../context/EngineContext";
import { PlatformBridge } from "../platform/PlatformBridge";

export const CinematicChainPanel: React.FC = () => {
  const { playCinematic, recordCinematicToWebM, captureCameraShot, applyCameraShot } = useEngine();
  const {
    project,
    selectedCinematicId,
    selectedCinematicStepId,
    setSelectedCinematicId,
    setSelectedCinematicStepId,
    updateCinematic,
    addCinematicStep,
    isRecording,
    setRecording,
    setStatusMessage
  } = useProjectStore();

  const activeScene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  const characters = activeScene?.characters ?? [];
  const cameraBookmarks = activeScene?.cameraBookmarks ?? [];
  const defaultCharId = characters[0]?.id ?? "hana";
  const chain = project.cinematics.find((c) => c.id === selectedCinematicId) ?? project.cinematics[0];
  const videoAssets = project.assets.filter((a) => a.kind === "video");

  if (!chain) return null;

  const createStep = (type: CinematicStep["type"]) => {
    const id = `step_${Date.now().toString(36)}`;
    let step: CinematicStep;
    switch (type) {
      case "camera":
        step = {
          id,
          label: "Plano de Cámara",
          type: "camera",
          durationSec: 1.2,
          camera: { preset: "medium", targetCharacterId: defaultCharId },
          easing: "easeInOut"
        };
        break;
      case "animation":
        step = {
          id,
          label: "Animación + Expresión",
          type: "animation",
          durationSec: 1.6,
          characterId: defaultCharId,
          animation: "wave",
          expression: "happy"
        };
        break;
      case "effect":
        step = {
          id,
          label: "Efecto / Luz",
          type: "effect",
          durationSec: 0.8,
          lightPreset: "neon_night",
          sceneParticles: "sakura",
          cameraShake: 0.15
        };
        break;
      case "dialogue":
        step = {
          id,
          label: "Subtítulo / Diálogo",
          type: "dialogue",
          durationSec: 2.2,
          speaker: characters[0]?.name ?? "Hana",
          text: "¡Mira esta toma cinematográfica!"
        };
        break;
      case "video":
        step = {
          id,
          label: "Video Pregrabado",
          type: "video",
          durationSec: 3.0,
          videoAssetId: videoAssets[0]?.id
        };
        break;
      case "wait":
      default:
        step = { id, label: "Pausa", type: "wait", durationSec: 1.0 };
        break;
    }
    addCinematicStep(chain.id, step);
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
  };

  const handlePlay = () => {
    playCinematic(chain.id);
    setStatusMessage(`Reproduciendo cinemática: ${chain.name}`);
  };

  const handleRecordWebM = async () => {
    if (isRecording) return;
    try {
      setRecording(true);
      setStatusMessage("Grabando cinemática en GPU (.webm)...");
      const blob = await recordCinematicToWebM(chain.id);
      const saved = await PlatformBridge.saveBinaryBlob(
        blob,
        `${chain.name.toLowerCase().replace(/\s+/g, "-")}.webm`
      );
      setStatusMessage(`Cinemática pregrabada guardada: ${saved}`);
    } catch (err) {
      setStatusMessage(`No se pudo grabar: ${String(err)}`);
    } finally {
      setRecording(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <select
            className="studio-input flex-1 font-medium"
            value={chain.id}
            onChange={(e) => setSelectedCinematicId(e.target.value)}
          >
            {project.cinematics.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.steps.length} pasos)
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button className="studio-btn-primary" onClick={handlePlay} disabled={isRecording}>
            <Play className="h-3.5 w-3.5" /> Reproducir
          </button>
          <button className="studio-btn" onClick={handleRecordWebM} disabled={isRecording}>
            <Video className="h-3.5 w-3.5 text-rose-400" />
            {isRecording ? "Grabando..." : "Grabar .webm"}
          </button>
        </div>

        {/* Add Step Buttons */}
        <div className="grid grid-cols-3 gap-1 pt-1">
          <button className="studio-btn text-[10px]" onClick={() => createStep("camera")}>
            + Cámara
          </button>
          <button className="studio-btn text-[10px]" onClick={() => createStep("animation")}>
            + Animación
          </button>
          <button className="studio-btn text-[10px]" onClick={() => createStep("effect")}>
            + Efecto/Luz
          </button>
          <button className="studio-btn text-[10px]" onClick={() => createStep("dialogue")}>
            + Diálogo
          </button>
          <button className="studio-btn text-[10px]" onClick={() => createStep("wait")}>
            + Pausa
          </button>
          <button className="studio-btn text-[10px]" onClick={() => createStep("video")}>
            + Video
          </button>
        </div>
      </div>

      {/* Steps List */}
      <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
        {chain.steps.map((step, idx) => {
          const isStepSelected = step.id === selectedCinematicStepId;
          return (
            <div
              key={step.id}
              onClick={() => setSelectedCinematicStepId(step.id)}
              className={`space-y-2 rounded-xl border p-2.5 text-[11px] transition ${
                isStepSelected
                  ? "border-sky-400/70 bg-sky-950/25 ring-1 ring-sky-400/35"
                  : "border-slate-800 bg-slate-900/70 hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-sky-300">
                  <Clapperboard className="h-3 w-3" /> {idx + 1}. {step.type}
                </span>
                <input
                  className="flex-1 bg-transparent text-xs font-medium text-slate-100 outline-none"
                  value={step.label}
                  onChange={(e) => updateStep(step.id, { label: e.target.value })}
                />
                <button
                  type="button"
                  title="Reproducir desde este paso"
                  onClick={(e) => {
                    e.stopPropagation();
                    playCinematic(chain.id, idx);
                    setStatusMessage(`Reproduciendo "${chain.name}" desde el paso ${idx + 1}.`);
                  }}
                  className="p-0.5 text-emerald-400 hover:text-emerald-200"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                </button>
                <button
                  type="button"
                  className="p-0.5 text-slate-400 hover:text-slate-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    moveStep(idx, -1);
                  }}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  className="p-0.5 text-slate-400 hover:text-slate-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    moveStep(idx, 1);
                  }}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  className="p-0.5 text-slate-400 hover:text-rose-400"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeStep(step.id);
                    if (selectedCinematicStepId === step.id) setSelectedCinematicStepId(null);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Duration & Parallel */}
              <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                <label className="flex items-center gap-1.5">
                  <span>Duración (s):</span>
                  <input
                    type="number"
                    min={0.1}
                    max={30}
                    step={0.1}
                    value={step.durationSec}
                    onChange={(e) => updateStep(step.id, { durationSec: Number(e.target.value) })}
                    className="w-16 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-slate-100"
                  />
                </label>
                <label className="flex cursor-pointer items-center gap-1 text-slate-300">
                  <input
                    type="checkbox"
                    checked={Boolean(step.parallel)}
                    onChange={(e) => updateStep(step.id, { parallel: e.target.checked })}
                    className="accent-sky-400"
                  />
                  En paralelo
                </label>
              </div>

              {step.type === "camera" && (
                <div className="space-y-1.5">
                  <div className="flex gap-1.5">
                    <select
                      className="studio-input flex-1"
                      value={step.camera?.preset ?? "medium"}
                      onChange={(e) =>
                        updateStep(step.id, {
                          camera: {
                            ...step.camera,
                            preset: e.target.value as CameraPresetName,
                            targetCharacterId: defaultCharId
                          }
                        })
                      }
                    >
                      <option value="closeup">Primer Plano (Rostro)</option>
                      <option value="medium">Plano Medio</option>
                      <option value="wide">Plano General</option>
                      <option value="over_shoulder">Sobre el Hombro</option>
                      <option value="custom">Vista Capturada (Custom)</option>
                    </select>
                    <button
                      type="button"
                      className="studio-btn shrink-0"
                      title="Capturar posición exacta actual de la cámara 3D"
                      onClick={() => {
                        const shot = captureCameraShot();
                        if (shot) {
                          updateStep(step.id, { camera: shot });
                          setStatusMessage("Vista de cámara actual capturada en el paso.");
                        }
                      }}
                    >
                      <Camera className="h-3.5 w-3.5 text-sky-400" /> Capturar
                    </button>
                  </div>
                  {cameraBookmarks.length > 0 && (
                    <select
                      aria-label="Usar marcador de cámara de la escena"
                      className="studio-input w-full text-[10.5px]"
                      defaultValue=""
                      onChange={(e) => {
                        const bm = cameraBookmarks.find((b) => b.id === e.target.value);
                        if (!bm) return;
                        updateStep(step.id, { camera: bm.shot });
                        applyCameraShot(bm.shot, 0.45);
                        setStatusMessage(`Marcador aplicado: ${bm.name}`);
                        e.target.value = "";
                      }}
                    >
                      <option value="">Usar marcador de cámara de la escena...</option>
                      {cameraBookmarks.map((bm) => (
                        <option key={bm.id} value={bm.id}>
                          {bm.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

            {step.type === "animation" && (
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  className="studio-input"
                  value={step.animation ?? "idle"}
                  onChange={(e) => updateStep(step.id, { animation: e.target.value })}
                >
                  {PROCEDURAL_ANIM_LIST.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                  {project.assets
                    .filter((a) => a.kind === "vrma")
                    .map((a) => (
                      <option key={a.id} value={`vrma:${a.id}`}>
                        VRMA: {a.name}
                      </option>
                    ))}
                </select>
                <select
                  className="studio-input"
                  value={step.expression ?? "neutral"}
                  onChange={(e) =>
                    updateStep(step.id, { expression: e.target.value as ExpressionPresetName })
                  }
                >
                  <option value="neutral">Neutral</option>
                  <option value="happy">Feliz</option>
                  <option value="surprised">Sorpresa</option>
                  <option value="relaxed">Relajado</option>
                  <option value="sad">Triste</option>
                  <option value="angry">Enojado</option>
                </select>
              </div>
            )}

            {step.type === "effect" && (
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  className="studio-input"
                  value={step.lightPreset ?? ""}
                  onChange={(e) =>
                    updateStep(step.id, {
                      lightPreset: (e.target.value || undefined) as LightingPresetId | undefined
                    })
                  }
                >
                  <option value="">(Sin cambio de luz)</option>
                  <option value="sunny_day">Día Soleado</option>
                  <option value="anime_sunset">Atardecer Anime</option>
                  <option value="neon_night">Noche Neón</option>
                  <option value="studio">Estudio</option>
                  <option value="dramatic">Dramático</option>
                </select>
                <select
                  className="studio-input"
                  value={step.sceneParticles ?? ""}
                  onChange={(e) =>
                    updateStep(step.id, {
                      sceneParticles: (e.target.value || undefined) as SceneParticlePreset | undefined
                    })
                  }
                >
                  <option value="">(Sin cambio partículas)</option>
                  <option value="none">Ninguna</option>
                  <option value="sakura">Sakura</option>
                  <option value="dust">Polvo Mágico</option>
                  <option value="rain">Lluvia</option>
                  <option value="snow">Nieve</option>
                </select>
              </div>
            )}

            {step.type === "dialogue" && (
              <div className="space-y-1">
                <input
                  className="studio-input"
                  placeholder="Hablante"
                  value={step.speaker ?? ""}
                  onChange={(e) => updateStep(step.id, { speaker: e.target.value })}
                />
                <textarea
                  rows={2}
                  className="studio-input"
                  value={step.text ?? ""}
                  onChange={(e) => updateStep(step.id, { text: e.target.value })}
                />
              </div>
            )}

            {step.type === "video" && (
              <div className="space-y-1">
                <select
                  className="studio-input"
                  value={step.videoAssetId ?? ""}
                  onChange={(e) => updateStep(step.id, { videoAssetId: e.target.value })}
                >
                  <option value="">Selecciona un video .webm/.mp4 de Recursos...</option>
                  {videoAssets.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
                {videoAssets.length === 0 && (
                  <div className="flex items-center gap-1 text-[10px] text-amber-300">
                    <Sparkles className="h-3 w-3" /> Importa un .webm/.mp4 en Recursos o graba uno arriba.
                  </div>
                )}
              </div>
            )}
          </div>
          );
        })}
      </div>
    </div>
  );
};
