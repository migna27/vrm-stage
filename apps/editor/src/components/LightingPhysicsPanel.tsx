import React from "react";
import {
  Box,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Lightbulb,
  Link2,
  Music,
  Package,
  Plus,
  Sparkles,
  Sun,
  Trash2,
  Wind
} from "lucide-react";
import {
  BUILTIN_SCENE_PROP_LIST,
  DEFAULT_SCENE_AUDIO,
  DEFAULT_SHADER_OVERRIDE,
  getBuiltinScenePropMeta,
  getDefaultInteractionPresetForProp,
  PROP_INTERACTION_PRESET_LIST,
  type BgmPresetId,
  type BuiltinScenePropId,
  type LightingPresetId,
  type PropInteractionPresetId,
  type PropStateMode,
  type SceneCollider,
  type SceneParticlePreset,
  type SfxPresetId,
  type ShaderPresetId,
  type StagePresetId
} from "@vrmstage/project-schema";
import { useProjectStore } from "../store/useProjectStore";
import { useEngine } from "../context/EngineContext";
import {
  StudioCard,
  StudioColorPicker,
  StudioSectionTitle,
  StudioSlider,
  Vec3ControlGroup
} from "./ui/StudioPrimitives";

const BGM_PRESETS: { id: BgmPresetId; label: string }[] = [
  { id: "none", label: "Ninguna" },
  { id: "anime_chill", label: "Anime Chill" },
  { id: "cyber_pulse", label: "Pulso Cyber" },
  { id: "shrine_breeze", label: "Brisa Santuario" },
  { id: "dramatic_tension", label: "Tensión Dramática" }
];

const SFX_QUICK_BUTTONS: { id: SfxPresetId; label: string }[] = [
  { id: "chime", label: "Chime" },
  { id: "confirm", label: "Confirm" },
  { id: "quest_complete", label: "Misión" },
  { id: "magic_sparkle", label: "Magia" }
];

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

const PROP_SHADER_PRESETS: { id: ShaderPresetId; label: string }[] = [
  { id: "original", label: "Material original" },
  { id: "hologram", label: "Holograma" },
  { id: "neon_emissive", label: "Neón emisivo" },
  { id: "crystal_ghost", label: "Cristal / Fantasma" },
  { id: "rim_glow", label: "Rim Glow Anime" },
  { id: "toon_flat", label: "Toon Plano" }
];

export const LightingPhysicsPanel: React.FC = () => {
  const { environmentStats, playSfx, showColliderHelpers, setShowColliderHelpers } = useEngine();
  const {
    project,
    selectedPropId,
    gizmoTargetKind,
    setSelectedPropId,
    setSelectedTriggerId,
    setGizmoTargetKind,
    setActiveTab,
    addSceneProp,
    updateSceneProp,
    duplicateSceneProp,
    removeSceneProp,
    linkPropToTrigger,
    updateActiveScene,
    applyLightingPreset,
    updateLighting,
    updatePostFx,
    setSceneParticles,
    updatePhysics,
    updateSceneAudio
  } = useProjectStore();

  const scene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  if (!scene) return null;

  const { lighting, postFx, physics } = scene;
  const sceneProps = scene.props ?? [];
  const selectedProp = sceneProps.find((p) => p.id === selectedPropId) ?? null;
  const glbAssets = project.assets.filter((a) => a.kind === "glb");
  const audio = scene.audio ?? DEFAULT_SCENE_AUDIO;
  const audioAssets = project.assets.filter((a) => a.kind === "audio");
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
      <StudioCard variant="indigo">
        <StudioSectionTitle
          icon={<Layers className="h-3.5 w-3.5" />}
          title="Escenario Base 3D"
          accent="indigo"
        />
        <div className="grid grid-cols-2 gap-1.5">
          {STAGE_PRESET_CARDS.map((st) => (
            <button
              key={st.id}
              onClick={() => updateActiveScene((s) => ({ ...s, stagePreset: st.id }))}
              className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition ${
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
      </StudioCard>

      {/* 3D Scene Props */}
      <StudioCard>
        <StudioSectionTitle
          icon={<Package className="h-3.5 w-3.5 text-violet-400" />}
          title={`Objetos / Props 3D (${sceneProps.length})`}
          accent="indigo"
        />
        <div className="space-y-1.5">
          <div className="text-[10px] text-slate-400">Añadir rápido (8 props integrados)</div>
          <div className="grid grid-cols-4 gap-1">
            {BUILTIN_SCENE_PROP_LIST.map((meta) => (
              <button
                key={meta.id}
                type="button"
                title={`Añadir ${meta.label}`}
                onClick={() =>
                  addSceneProp({
                    builtinProp: meta.id,
                    name: meta.label,
                    color: meta.defaultColor,
                    solid: true
                  })
                }
                className="flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded border border-slate-800 bg-slate-950/70 px-1 py-1.5 text-center text-[9.5px] font-medium text-slate-200 transition hover:border-violet-400/60 hover:bg-violet-500/15"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: meta.defaultColor }}
                  aria-hidden="true"
                />
                <span className="w-full truncate">{meta.label.split(" ")[0]}</span>
              </button>
            ))}
          </div>

          {glbAssets.length > 0 && (
            <label className="block space-y-1 pt-1 text-[10px] text-slate-400">
              <span>Colocar modelo .GLB de tu biblioteca</span>
              <select
                value=""
                onChange={(e) => {
                  const assetId = e.target.value;
                  if (!assetId) return;
                  const asset = glbAssets.find((a) => a.id === assetId);
                  if (!asset) return;
                  addSceneProp({
                    name: asset.name.replace(/\.(glb|gltf)$/i, ""),
                    kind: "glb_asset",
                    assetId: asset.id,
                    solid: true
                  });
                }}
                className="studio-input text-[10.5px]"
              >
                <option value="">+ Elegir archivo .GLB...</option>
                {glbAssets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {/* Prop list */}
        <div className="max-h-36 space-y-1 overflow-y-auto pt-1">
          {sceneProps.length === 0 ? (
            <div className="rounded border border-dashed border-slate-800 bg-slate-950/40 px-2.5 py-2 text-center text-[10.5px] text-slate-500">
              Sin objetos 3D en esta escena. Usa los botones de arriba o importa un .GLB.
            </div>
          ) : (
            sceneProps.map((prop) => {
              const isSelected = selectedPropId === prop.id && gizmoTargetKind === "prop";
              return (
                <div
                  key={prop.id}
                  className={`flex items-center justify-between gap-1 rounded border px-2 py-1 text-[11px] transition ${
                    isSelected
                      ? "border-violet-400/60 bg-violet-500/20 text-violet-100"
                      : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPropId(prop.id);
                      setGizmoTargetKind("prop");
                    }}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
                  >
                    <Package
                      className="h-3 w-3 shrink-0"
                      style={{ color: prop.visible ? prop.color || "#a78bfa" : "#475569" }}
                      aria-hidden="true"
                    />
                    <span className={`truncate ${!prop.visible ? "line-through opacity-50" : ""}`}>
                      {prop.name}
                    </span>
                    {prop.solid && (
                      <span className="shrink-0 rounded bg-cyan-500/15 px-1 font-mono text-[8.5px] text-cyan-300">
                        sólido
                      </span>
                    )}
                  </button>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      title={prop.visible ? "Ocultar objeto" : "Mostrar objeto"}
                      onClick={() =>
                        updateSceneProp(prop.id, (prev) => ({ ...prev, visible: !prev.visible }))
                      }
                      className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                    >
                      {prop.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      title="Duplicar objeto"
                      onClick={() => duplicateSceneProp(prop.id)}
                      className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-emerald-300"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title="Eliminar objeto"
                      onClick={() => removeSceneProp(prop.id)}
                      className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Inline Editor for Selected Prop */}
        {selectedProp && (
          <div className="space-y-2 rounded-lg border border-violet-500/25 bg-slate-950/65 p-2.5 text-[10.5px]">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-semibold text-violet-200">{selectedProp.name}</span>
              <select
                aria-label="Tipo de objeto 3D"
                value={selectedProp.kind}
                onChange={(e) => {
                  const nextKind = e.target.value as "builtin_prop" | "glb_asset";
                  updateSceneProp(selectedProp.id, (prev) =>
                    nextKind === "builtin_prop"
                      ? {
                          ...prev,
                          kind: "builtin_prop",
                          builtinProp: prev.builtinProp ?? "chest",
                          color: prev.color ?? getBuiltinScenePropMeta(prev.builtinProp).defaultColor
                        }
                      : {
                          ...prev,
                          kind: "glb_asset",
                          assetId: prev.assetId ?? glbAssets[0]?.id
                        }
                  );
                }}
                className="studio-input w-28 py-0.5 text-[10px]"
              >
                <option value="builtin_prop">Integrado</option>
                <option value="glb_asset">Modelo .GLB</option>
              </select>
            </div>

            {selectedProp.kind === "builtin_prop" ? (
              <div className="grid grid-cols-[1fr_auto] items-end gap-2">
                <label className="block space-y-0.5">
                  <span className="text-[10px] text-slate-400">Forma 3D</span>
                  <select
                    value={selectedProp.builtinProp ?? "chest"}
                    onChange={(e) => {
                      const nextBuiltin = e.target.value as BuiltinScenePropId;
                      const meta = getBuiltinScenePropMeta(nextBuiltin);
                      updateSceneProp(selectedProp.id, (prev) => ({
                        ...prev,
                        builtinProp: nextBuiltin,
                        color: meta.defaultColor
                      }));
                    }}
                    className="studio-input py-0.5 text-[10.5px]"
                  >
                    {BUILTIN_SCENE_PROP_LIST.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="rounded bg-slate-900/80 px-1.5 py-1">
                  <StudioColorPicker
                    label="Color"
                    value={
                      selectedProp.color ?? getBuiltinScenePropMeta(selectedProp.builtinProp).defaultColor
                    }
                    onChange={(color) =>
                      updateSceneProp(selectedProp.id, (prev) => ({ ...prev, color }))
                    }
                  />
                </div>
              </div>
            ) : (
              <label className="block space-y-0.5">
                <span className="text-[10px] text-slate-400">Archivo .GLB</span>
                <select
                  value={selectedProp.assetId ?? ""}
                  onChange={(e) =>
                    updateSceneProp(selectedProp.id, (prev) => ({
                      ...prev,
                      assetId: e.target.value || undefined
                    }))
                  }
                  className="studio-input py-0.5 text-[10.5px]"
                >
                  <option value="">(Sin asignar)</option>
                  {glbAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="flex items-center justify-between gap-2 text-[10.5px]">
              <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
                <input
                  type="checkbox"
                  checked={selectedProp.solid ?? false}
                  onChange={(e) =>
                    updateSceneProp(selectedProp.id, (prev) => ({
                      ...prev,
                      solid: e.target.checked
                    }))
                  }
                  className="accent-violet-400"
                />
                Sólido (colisión automática)
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
                <input
                  type="checkbox"
                  checked={selectedProp.visible}
                  onChange={(e) =>
                    updateSceneProp(selectedProp.id, (prev) => ({
                      ...prev,
                      visible: e.target.checked
                    }))
                  }
                  className="accent-violet-400"
                />
                Visible
              </label>
            </div>

            <label className="block space-y-0.5">
              <span className="text-[10px] text-slate-400">Shader rápido</span>
              <select
                value={selectedProp.shaderOverride?.preset ?? "original"}
                onChange={(e) => {
                  const preset = e.target.value as ShaderPresetId;
                  updateSceneProp(selectedProp.id, (prev) => ({
                    ...prev,
                    shaderOverride:
                      preset === "original"
                        ? undefined
                        : {
                            ...(prev.shaderOverride ?? DEFAULT_SHADER_OVERRIDE),
                            preset
                          }
                  }));
                }}
                className="studio-input py-0.5 text-[10.5px]"
              >
                {PROP_SHADER_PRESETS.map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-0.5">
              <span className="text-[10px] text-slate-400">Estado inicial al jugar</span>
              <select
                aria-label="Estado inicial del objeto 3D"
                value={selectedProp.initialState ?? "default"}
                onChange={(e) =>
                  updateSceneProp(selectedProp.id, (prev) => ({
                    ...prev,
                    initialState: e.target.value as PropStateMode
                  }))
                }
                className="studio-input py-0.5 text-[10.5px]"
              >
                <option value="default">Normal / Cerrado</option>
                <option value="open">Abierto (Cofre)</option>
                <option value="activated">Activado (Brillo / Giro)</option>
                <option value="hidden">Oculto (Recogido)</option>
              </select>
            </label>

            {/* Linked Triggers (Props ↔ Triggers) */}
            {(() => {
              const linkedTriggers = (scene.triggers ?? []).filter(
                (t) => t.linkedPropId === selectedProp.id
              );
              const defaultPreset = getDefaultInteractionPresetForProp(selectedProp);
              const defaultMeta =
                PROP_INTERACTION_PRESET_LIST.find((p) => p.id === defaultPreset) ??
                PROP_INTERACTION_PRESET_LIST[0];
              return (
                <div className="space-y-1.5 border-t border-violet-500/20 pt-2">
                  <div className="flex items-center justify-between text-[10px] font-semibold text-violet-200">
                    <span className="flex items-center gap-1">
                      <Link2 className="h-3 w-3 text-emerald-400" />
                      Interacción RPG ({linkedTriggers.length})
                    </span>
                  </div>

                  {linkedTriggers.length > 0 && (
                    <div className="space-y-1">
                      {linkedTriggers.map((tr) => (
                        <button
                          key={tr.id}
                          type="button"
                          onClick={() => {
                            setSelectedTriggerId(tr.id);
                            setGizmoTargetKind("trigger");
                            setActiveTab("gameplay");
                          }}
                          className="flex w-full cursor-pointer items-center justify-between gap-1 rounded border border-emerald-500/35 bg-emerald-950/30 px-2 py-1 text-left text-[10px] text-emerald-200 transition hover:border-emerald-400/70 hover:bg-emerald-950/50"
                        >
                          <span className="truncate font-medium">{tr.name}</span>
                          <span className="shrink-0 font-mono text-[9px] text-emerald-300/80">
                            Editar →
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => linkPropToTrigger(selectedProp.id, defaultPreset)}
                    className="flex w-full cursor-pointer items-center justify-center gap-1 rounded border border-emerald-400/45 bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-100 transition hover:bg-emerald-500/25"
                  >
                    <Plus className="h-3 w-3" />
                    Vincular: {defaultMeta.label}
                  </button>

                  <select
                    aria-label="Añadir otro preset de interacción"
                    value=""
                    onChange={(e) => {
                      const preset = e.target.value as PropInteractionPresetId;
                      if (!preset) return;
                      linkPropToTrigger(selectedProp.id, preset);
                    }}
                    className="studio-input py-0.5 text-[10px]"
                  >
                    <option value="">+ Otra interacción (5 presets)...</option>
                    {PROP_INTERACTION_PRESET_LIST.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })()}
          </div>
        )}
      </StudioCard>

      {/* 1-Click Lighting Presets */}
      <StudioCard>
        <StudioSectionTitle
          icon={<Sun className="h-3.5 w-3.5" />}
          title="Presets de Iluminación (1 Clic)"
          accent="sky"
        />
        <div className="grid grid-cols-2 gap-1.5">
          {LIGHT_PRESET_CARDS.map((p) => (
            <button
              key={p.id}
              onClick={() => applyLightingPreset(p.id)}
              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition ${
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
        <div className="space-y-2 pt-2">
          <div className="grid grid-cols-3 gap-1.5">
            <div className="rounded bg-slate-950/70 p-1.5">
              <StudioColorPicker
                label="Key"
                value={lighting.keyColor}
                onChange={(keyColor) => updateLighting({ keyColor })}
              />
            </div>
            <div className="rounded bg-slate-950/70 p-1.5">
              <StudioColorPicker
                label="Fill"
                value={lighting.fillColor}
                onChange={(fillColor) => updateLighting({ fillColor })}
              />
            </div>
            <div className="rounded bg-slate-950/70 p-1.5">
              <StudioColorPicker
                label="Rim"
                value={lighting.rimColor}
                onChange={(rimColor) => updateLighting({ rimColor })}
              />
            </div>
          </div>

          <StudioSlider
            label="Luz Principal (Key)"
            value={lighting.keyIntensity}
            min={0}
            max={5}
            step={0.1}
            accent="amber"
            formatValue={(v) => v.toFixed(1)}
            onChange={(keyIntensity) => updateLighting({ keyIntensity })}
          />
          <StudioSlider
            label="Luz de Contorno (Rim Anime)"
            value={lighting.rimIntensity}
            min={0}
            max={5}
            step={0.1}
            accent="fuchsia"
            formatValue={(v) => v.toFixed(1)}
            onChange={(rimIntensity) => updateLighting({ rimIntensity })}
          />
          <div className="grid grid-cols-2 gap-2">
            <StudioSlider
              label="Ángulo Sol"
              value={lighting.keyAzimuthDeg}
              min={-180}
              max={180}
              step={1}
              formatValue={(v) => `${Math.round(v)}°`}
              onChange={(keyAzimuthDeg) => updateLighting({ keyAzimuthDeg })}
            />
            <StudioSlider
              label="Altura Sol"
              value={lighting.keyElevationDeg}
              min={10}
              max={85}
              step={1}
              formatValue={(v) => `${Math.round(v)}°`}
              onChange={(keyElevationDeg) => updateLighting({ keyElevationDeg })}
            />
          </div>
          <div className="flex items-center justify-between pt-1 text-[11px]">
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
      </StudioCard>

      {/* Dynamic Scene Lights */}
      <StudioCard>
        <StudioSectionTitle
          icon={<Lightbulb className="h-3.5 w-3.5" />}
          title={`Luces Dinámicas (${lighting.dynamicLights.length})`}
          accent="sky"
          right={
            <button className="studio-btn py-1 text-[10px]" onClick={addDynamicLight}>
              <Plus className="h-3 w-3" /> Añadir
            </button>
          }
        />
        {lighting.dynamicLights.map((dl) => (
          <div key={dl.id} className="space-y-1.5 rounded-lg bg-slate-950/70 p-2 text-[11px]">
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
                className="h-5 w-6 cursor-pointer bg-transparent"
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
                className="w-20 cursor-pointer accent-cyan-400"
              />
              <button
                className="cursor-pointer text-slate-500 hover:text-rose-400"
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
      </StudioCard>

      {/* Post-FX & Scene Particles */}
      <StudioCard>
        <StudioSectionTitle
          icon={<Sparkles className="h-3.5 w-3.5" />}
          title="Post-Procesado y Partículas"
          accent="purple"
        />
        <label className="flex cursor-pointer items-center justify-between text-[11px] text-slate-300">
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
            <StudioSlider
              label="Fuerza"
              value={postFx.bloomStrength}
              min={0}
              max={2}
              step={0.05}
              accent="fuchsia"
              onChange={(bloomStrength) => updatePostFx({ bloomStrength })}
            />
            <StudioSlider
              label="Umbral"
              value={postFx.bloomThreshold}
              min={0.1}
              max={1.2}
              step={0.02}
              accent="fuchsia"
              onChange={(bloomThreshold) => updatePostFx({ bloomThreshold })}
            />
          </div>
        )}
        <StudioSlider
          label="Exposición"
          value={postFx.exposure}
          min={0.5}
          max={2.0}
          step={0.05}
          accent="fuchsia"
          onChange={(exposure) => updatePostFx({ exposure })}
        />

        <div className="pt-1 text-[11px]">
          <div className="mb-1 text-slate-400">Partículas Globales de Escena</div>
          <div className="grid grid-cols-3 gap-1">
            {PARTICLE_PRESETS.map((pp) => (
              <button
                key={pp.id}
                onClick={() => setSceneParticles(pp.id)}
                className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] ${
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
      </StudioCard>

      {/* Physics World Controls */}
      <StudioCard variant="emerald">
        <StudioSectionTitle
          icon={<Wind className="h-3.5 w-3.5" />}
          title="Físicas y Viento Global"
          accent="emerald"
        />
        <div className="grid grid-cols-2 gap-2">
          <StudioSlider
            label="Viento X"
            value={physics.wind[0]}
            min={-2.5}
            max={2.5}
            step={0.05}
            accent="emerald"
            onChange={(val) => updatePhysics({ wind: [val, physics.wind[1], physics.wind[2]] })}
          />
          <StudioSlider
            label="Viento Z"
            value={physics.wind[2]}
            min={-2.5}
            max={2.5}
            step={0.05}
            accent="emerald"
            onChange={(val) => updatePhysics({ wind: [physics.wind[0], physics.wind[1], val] })}
          />
          <StudioSlider
            label="Turbulencia"
            value={physics.windTurbulence}
            min={0}
            max={2}
            step={0.05}
            accent="emerald"
            onChange={(windTurbulence) => updatePhysics({ windTurbulence })}
          />
          <StudioSlider
            label="Gravedad"
            value={physics.gravity}
            min={-20}
            max={-2}
            step={0.5}
            accent="emerald"
            formatValue={(v) => v.toFixed(1)}
            onChange={(gravity) => updatePhysics({ gravity })}
          />
        </div>
      </StudioCard>

      {/* Scene Colliders Editor */}
      <StudioCard>
        <StudioSectionTitle
          icon={<Box className="h-3.5 w-3.5" />}
          title={`Colisiones del Escenario (${physics.colliders.length})`}
          accent="sky"
          right={
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="studio-btn px-2 py-0.5 text-[10px]"
                onClick={() => {
                  const nextCol: SceneCollider = {
                    id: `col_${Date.now().toString(36)}`,
                    name: `Caja ${physics.colliders.length + 1}`,
                    shape: "box",
                    position: [0, 0.5, 2],
                    size: [1.5, 1, 1.5]
                  };
                  updatePhysics({ colliders: [...physics.colliders, nextCol] });
                }}
              >
                + Caja
              </button>
              <button
                type="button"
                className="studio-btn px-2 py-0.5 text-[10px]"
                onClick={() => {
                  const nextCol: SceneCollider = {
                    id: `col_${Date.now().toString(36)}`,
                    name: `Esfera ${physics.colliders.length + 1}`,
                    shape: "sphere",
                    position: [0, 0.6, 2],
                    size: [1.2, 1.2, 1.2]
                  };
                  updatePhysics({ colliders: [...physics.colliders, nextCol] });
                }}
              >
                + Esfera
              </button>
            </div>
          }
        />

        <label className="flex cursor-pointer items-center justify-between text-[11px] text-slate-300">
          <span>Mostrar wireframes 3D</span>
          <input
            type="checkbox"
            checked={showColliderHelpers}
            onChange={(e) => setShowColliderHelpers(e.target.checked)}
            className="accent-cyan-400"
          />
        </label>

        {physics.colliders.length === 0 ? (
          <div className="text-[10.5px] text-slate-500">
            Añade cajas o esferas para bloquear el paso en modo 3ª persona.
          </div>
        ) : (
          <div className="space-y-2">
            {physics.colliders.map((col) => (
              <div key={col.id} className="space-y-1.5 rounded-lg bg-slate-950/70 p-2 text-[10.5px]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase text-cyan-300">
                      {col.shape === "sphere" ? "Esfera" : "Caja"}
                    </span>
                    <span className="font-medium text-slate-200">{col.name}</span>
                  </div>
                  <button
                    type="button"
                    className="cursor-pointer text-slate-500 hover:text-rose-400"
                    onClick={() =>
                      updatePhysics({
                        colliders: physics.colliders.filter((item) => item.id !== col.id)
                      })
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <Vec3ControlGroup
                  label="Posición"
                  value={col.position}
                  step={0.1}
                  onChange={(axis, val) => {
                    const nextPos: [number, number, number] = [...col.position];
                    nextPos[axis] = val;
                    updatePhysics({
                      colliders: physics.colliders.map((item) =>
                        item.id === col.id ? { ...item, position: nextPos } : item
                      )
                    });
                  }}
                />
                <Vec3ControlGroup
                  label={col.shape === "sphere" ? "Tamaño (X = diámetro)" : "Tamaño"}
                  value={col.size}
                  step={0.1}
                  onChange={(axis, val) => {
                    const nextSize: [number, number, number] = [...col.size];
                    nextSize[axis] = Math.max(0.1, val);
                    updatePhysics({
                      colliders: physics.colliders.map((item) =>
                        item.id === col.id ? { ...item, size: nextSize } : item
                      )
                    });
                  }}
                />
              </div>
            ))}
          </div>
        )}
      </StudioCard>

      {/* Audio, BGM & SFX Controls */}
      <StudioCard variant="sky">
        <StudioSectionTitle
          icon={<Music className="h-3.5 w-3.5" />}
          title="Audio, Música y SFX"
          accent="sky"
        />
        <label className="block space-y-1 text-[11px]">
          <span className="text-slate-400">Música de fondo (Sintetizador WebAudio)</span>
          <select
            className="studio-input"
            value={audio.bgmPreset}
            onChange={(e) =>
              updateSceneAudio({ bgmPreset: e.target.value as BgmPresetId, bgmAssetId: undefined })
            }
          >
            {BGM_PRESETS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </label>

        {audioAssets.length > 0 && (
          <label className="block space-y-1 text-[11px]">
            <span className="text-slate-400">Pista de audio importada (opcional)</span>
            <select
              className="studio-input"
              value={audio.bgmAssetId ?? ""}
              onChange={(e) =>
                updateSceneAudio({ bgmAssetId: e.target.value || undefined })
              }
            >
              <option value="">(Usar preset de sintetizador)</option>
              {audioAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="grid grid-cols-2 gap-2">
          <StudioSlider
            label="Volumen BGM"
            value={audio.bgmVolume}
            min={0}
            max={1}
            step={0.05}
            formatValue={(v) => `${Math.round(v * 100)}%`}
            onChange={(bgmVolume) => updateSceneAudio({ bgmVolume })}
          />
          <StudioSlider
            label="Volumen SFX"
            value={audio.sfxVolume}
            min={0}
            max={1}
            step={0.05}
            formatValue={(v) => `${Math.round(v * 100)}%`}
            onChange={(sfxVolume) => updateSceneAudio({ sfxVolume })}
          />
        </div>

        <label className="flex cursor-pointer items-center justify-between text-[11px] text-slate-300">
          <span>Voces Typewriter (Voice Blips)</span>
          <input
            type="checkbox"
            checked={audio.voiceBlipEnabled}
            onChange={(e) => updateSceneAudio({ voiceBlipEnabled: e.target.checked })}
            className="accent-sky-400"
          />
        </label>

        <div className="space-y-1 pt-0.5 text-[10px]">
          <div className="text-slate-400">Probar SFX rápidos</div>
          <div className="grid grid-cols-4 gap-1">
            {SFX_QUICK_BUTTONS.map((s) => (
              <button
                key={s.id}
                type="button"
                className="studio-btn justify-center px-1.5 py-1 text-[10px]"
                onClick={() => playSfx(s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </StudioCard>
    </div>
  );
};
