import React from "react";
import { Layers, Lightbulb, Plus, Sparkles, Sun, Trash2, Wind } from "lucide-react";
import type {
  LightingPresetId,
  SceneParticlePreset,
  StagePresetId
} from "@vrmstage/project-schema";
import type { EnvironmentStats } from "@vrmstage/engine-core";
import { useProjectStore } from "../store/useProjectStore";

const STAGE_PRESET_CARDS: { id: StagePresetId; label: string }[] = [
  { id: "cyber_plaza", label: "Plaza Cyber" },
  { id: "shrine_garden", label: "Jardín Torii" },
  { id: "studio_cyclorama", label: "Estudio Foto" },
  { id: "minimal_grid", label: "Grilla Mínima" }
];

const LIGHT_PRESET_CARDS: { id: LightingPresetId; label: string; swatch: string }[] = [
  { id: "sunny_day", label: "Día Soleado", swatch: "from-sky-400 to-amber-200" },
  { id: "anime_sunset", label: "Atardecer Anime", swatch: "from-indigo-700 to-orange-400" },
  { id: "neon_night", label: "Noche Neón", swatch: "from-slate-950 to-fuchsia-600" },
  { id: "studio", label: "Estudio VRM", swatch: "from-slate-700 to-slate-300" },
  { id: "dramatic", label: "Dramático", swatch: "from-slate-950 to-amber-500" }
];

const PARTICLE_PRESETS: { id: SceneParticlePreset; label: string }[] = [
  { id: "none", label: "Ninguna" },
  { id: "sakura", label: "Pétalos Sakura" },
  { id: "dust", label: "Polvo Mágico" },
  { id: "rain", label: "Lluvia" },
  { id: "snow", label: "Nieve" }
];

interface Props {
  environmentStats?: EnvironmentStats | null;
}

export const LightingPhysicsPanel: React.FC<Props> = ({ environmentStats }) => {
  const {
    project,
    updateActiveScene,
    applyLightingPreset,
    updateLighting,
    updatePostFx,
    setSceneParticles,
    updatePhysics
  } = useProjectStore();

  const scene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  if (!scene) return null;

  const { lighting, postFx, physics } = scene;
  const activeStage: StagePresetId = scene.stagePreset ?? "cyber_plaza";

  const addDynamicLight = () => {
    updateLighting({
      dynamicLights: [
        ...lighting.dynamicLights,
        {
          id: `dl_${Date.now().toString(36)}`,
          name: `Luz ${lighting.dynamicLights.length + 1}`,
          enabled: true,
          kind: "point",
          position: [1.6, 1.8, 1.4],
          color: "#38bdf8",
          intensity: 2.5,
          distance: 8
        }
      ]
    });
  };

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3">
      {/* 3D Base Stage Presets & Auto-Optimization */}
      <div className="space-y-2 rounded-xl border border-indigo-500/25 bg-indigo-950/15 p-3">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
          <Layers className="h-3.5 w-3.5" /> Escenario Base 3D
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {STAGE_PRESET_CARDS.map((st) => (
            <button
              key={st.id}
              onClick={() => updateActiveScene((s) => ({ ...s, stagePreset: st.id }))}
              className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition cursor-pointer ${
                activeStage === st.id
                  ? "border-indigo-400 bg-indigo-500/20 text-indigo-100"
                  : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600"
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center justify-between pt-0.5 text-[11px] text-slate-300">
          <span>Auto-optimizar escenarios .GLB</span>
          <input
            type="checkbox"
            checked={scene.autoOptimizeEnvironment ?? true}
            onChange={(e) =>
              updateActiveScene((s) => ({ ...s, autoOptimizeEnvironment: e.target.checked }))
            }
            className="accent-indigo-400"
          />
        </label>
        {environmentStats && (
          <div className="rounded bg-slate-950/70 px-2 py-1 font-mono text-[10px] text-slate-300">
            GLB: {environmentStats.meshCount} mallas ·{" "}
            {environmentStats.triangleCount.toLocaleString()} tris ·{" "}
            {environmentStats.optimized ? "Optimizado" : "Sin optimizar"}
          </div>
        )}
      </div>

      {/* 1-Click Lighting Presets */}
      <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
          <Sun className="h-3.5 w-3.5" /> Presets de Iluminación (1 Clic)
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {LIGHT_PRESET_CARDS.map((p) => (
            <button
              key={p.id}
              onClick={() => applyLightingPreset(p.id)}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition cursor-pointer ${
                lighting.preset === p.id
                  ? "border-sky-400 bg-sky-500/15 text-sky-100"
                  : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600"
              }`}
            >
              <span className={`h-3.5 w-3.5 shrink-0 rounded-full bg-gradient-to-br ${p.swatch}`} />
              <span className="truncate">{p.label}</span>
            </button>
          ))}
        </div>

        {/* 3-Point Fine Tuning */}
        <div className="space-y-2 pt-2 text-[11px]">
          <div className="grid grid-cols-3 gap-1.5">
            <label className="flex flex-col items-center gap-1 rounded bg-slate-950/70 p-1.5">
              <span className="text-[10px] text-slate-400">Key</span>
              <input
                type="color"
                value={lighting.keyColor}
                onChange={(e) => updateLighting({ keyColor: e.target.value })}
                className="h-5 w-8 bg-transparent"
              />
            </label>
            <label className="flex flex-col items-center gap-1 rounded bg-slate-950/70 p-1.5">
              <span className="text-[10px] text-slate-400">Fill</span>
              <input
                type="color"
                value={lighting.fillColor}
                onChange={(e) => updateLighting({ fillColor: e.target.value })}
                className="h-5 w-8 bg-transparent"
              />
            </label>
            <label className="flex flex-col items-center gap-1 rounded bg-slate-950/70 p-1.5">
              <span className="text-[10px] text-slate-400">Rim</span>
              <input
                type="color"
                value={lighting.rimColor}
                onChange={(e) => updateLighting({ rimColor: e.target.value })}
                className="h-5 w-8 bg-transparent"
              />
            </label>
          </div>

          <label className="block">
            <div className="flex justify-between text-slate-400">
              <span>Luz Principal (Key)</span>
              <span>{lighting.keyIntensity.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={5}
              step={0.1}
              value={lighting.keyIntensity}
              onChange={(e) => updateLighting({ keyIntensity: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </label>
          <label className="block">
            <div className="flex justify-between text-slate-400">
              <span>Luz de Contorno (Rim Anime)</span>
              <span>{lighting.rimIntensity.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={5}
              step={0.1}
              value={lighting.rimIntensity}
              onChange={(e) => updateLighting({ rimIntensity: Number(e.target.value) })}
              className="w-full accent-pink-400"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label>
              <span className="text-slate-400">Ángulo Sol: {Math.round(lighting.keyAzimuthDeg)}°</span>
              <input
                type="range"
                min={-180}
                max={180}
                value={lighting.keyAzimuthDeg}
                onChange={(e) => updateLighting({ keyAzimuthDeg: Number(e.target.value) })}
                className="w-full accent-sky-400"
              />
            </label>
            <label>
              <span className="text-slate-400">Altura Sol: {Math.round(lighting.keyElevationDeg)}°</span>
              <input
                type="range"
                min={10}
                max={85}
                value={lighting.keyElevationDeg}
                onChange={(e) => updateLighting({ keyElevationDeg: Number(e.target.value) })}
                className="w-full accent-sky-400"
              />
            </label>
          </div>
          <div className="flex items-center justify-between pt-1">
            <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
              <input
                type="checkbox"
                checked={lighting.shadowsEnabled}
                onChange={(e) => updateLighting({ shadowsEnabled: e.target.checked })}
                className="accent-sky-400"
              />
              Sombras GPU
            </label>
            <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
              <input
                type="checkbox"
                checked={lighting.fogEnabled}
                onChange={(e) => updateLighting({ fogEnabled: e.target.checked })}
                className="accent-sky-400"
              />
              Niebla Atmosférica
            </label>
          </div>
        </div>
      </div>

      {/* Dynamic Scene Lights */}
      <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-cyan-300">
            <Lightbulb className="h-3.5 w-3.5" /> Luces Dinámicas ({lighting.dynamicLights.length})
          </span>
          <button className="studio-btn py-1 text-[10px]" onClick={addDynamicLight}>
            <Plus className="h-3 w-3" /> Añadir
          </button>
        </div>
        {lighting.dynamicLights.map((dl) => (
          <div key={dl.id} className="space-y-1.5 rounded-lg bg-slate-950/70 p-2">
            <div className="flex items-center justify-between gap-2">
              <input
                type="color"
                value={dl.color}
                onChange={(e) =>
                  updateLighting({
                    dynamicLights: lighting.dynamicLights.map((item) =>
                      item.id === dl.id ? { ...item, color: e.target.value } : item
                    )
                  })
                }
                className="h-5 w-6 bg-transparent"
              />
              <span className="flex-1 truncate font-medium text-slate-200">{dl.name}</span>
              <input
                type="range"
                min={0}
                max={8}
                step={0.2}
                value={dl.intensity}
                onChange={(e) =>
                  updateLighting({
                    dynamicLights: lighting.dynamicLights.map((item) =>
                      item.id === dl.id ? { ...item, intensity: Number(e.target.value) } : item
                    )
                  })
                }
                className="w-20 accent-cyan-400"
              />
              <button
                className="text-slate-500 hover:text-rose-400"
                onClick={() =>
                  updateLighting({
                    dynamicLights: lighting.dynamicLights.filter((item) => item.id !== dl.id)
                  })
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Post-FX & Scene Particles */}
      <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-[11px]">
        <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-purple-300">
          <Sparkles className="h-3.5 w-3.5" /> Post-Procesado y Partículas
        </div>
        <label className="flex cursor-pointer items-center justify-between text-slate-300">
          <span>Bloom GPU (Brillo Anime/Neón)</span>
          <input
            type="checkbox"
            checked={postFx.bloomEnabled}
            onChange={(e) => updatePostFx({ bloomEnabled: e.target.checked })}
            className="accent-purple-400"
          />
        </label>
        {postFx.bloomEnabled && (
          <div className="grid grid-cols-2 gap-2">
            <label>
              <span className="text-slate-400">Fuerza: {postFx.bloomStrength.toFixed(2)}</span>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={postFx.bloomStrength}
                onChange={(e) => updatePostFx({ bloomStrength: Number(e.target.value) })}
                className="w-full accent-purple-400"
              />
            </label>
            <label>
              <span className="text-slate-400">Umbral: {postFx.bloomThreshold.toFixed(2)}</span>
              <input
                type="range"
                min={0.1}
                max={1.2}
                step={0.02}
                value={postFx.bloomThreshold}
                onChange={(e) => updatePostFx({ bloomThreshold: Number(e.target.value) })}
                className="w-full accent-purple-400"
              />
            </label>
          </div>
        )}
        <label className="block">
          <div className="flex justify-between text-slate-400">
            <span>Exposición</span>
            <span>{postFx.exposure.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={2.0}
            step={0.05}
            value={postFx.exposure}
            onChange={(e) => updatePostFx({ exposure: Number(e.target.value) })}
            className="w-full accent-purple-400"
          />
        </label>

        <div className="pt-1">
          <div className="mb-1 text-slate-400">Partículas Globales de Escena</div>
          <div className="grid grid-cols-3 gap-1">
            {PARTICLE_PRESETS.map((pp) => (
              <button
                key={pp.id}
                onClick={() => setSceneParticles(pp.id)}
                className={`rounded-md border px-2 py-1 text-[11px] cursor-pointer ${
                  scene.sceneParticles === pp.id
                    ? "border-purple-400 bg-purple-500/20 text-purple-200"
                    : "border-slate-800 bg-slate-950/60 text-slate-300"
                }`}
              >
                {pp.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Physics World Controls */}
      <div className="space-y-2 rounded-xl border border-emerald-500/25 bg-emerald-950/15 p-3 text-[11px]">
        <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-emerald-300">
          <Wind className="h-3.5 w-3.5" /> Físicas y Viento Global
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label>
            <span className="text-slate-400">Viento X: {physics.wind[0].toFixed(2)}</span>
            <input
              type="range"
              min={-2.5}
              max={2.5}
              step={0.05}
              value={physics.wind[0]}
              onChange={(e) =>
                updatePhysics({ wind: [Number(e.target.value), physics.wind[1], physics.wind[2]] })
              }
              className="w-full accent-emerald-400"
            />
          </label>
          <label>
            <span className="text-slate-400">Viento Z: {physics.wind[2].toFixed(2)}</span>
            <input
              type="range"
              min={-2.5}
              max={2.5}
              step={0.05}
              value={physics.wind[2]}
              onChange={(e) =>
                updatePhysics({ wind: [physics.wind[0], physics.wind[1], Number(e.target.value)] })
              }
              className="w-full accent-emerald-400"
            />
          </label>
          <label>
            <span className="text-slate-400">Turbulencia: {physics.windTurbulence.toFixed(2)}</span>
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={physics.windTurbulence}
              onChange={(e) => updatePhysics({ windTurbulence: Number(e.target.value) })}
              className="w-full accent-emerald-400"
            />
          </label>
          <label>
            <span className="text-slate-400">Gravedad: {physics.gravity.toFixed(1)}</span>
            <input
              type="range"
              min={-20}
              max={-2}
              step={0.5}
              value={physics.gravity}
              onChange={(e) => updatePhysics({ gravity: Number(e.target.value) })}
              className="w-full accent-emerald-400"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
