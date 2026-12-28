import React from "react";
import type { ShaderOverrideConfig, ShaderPresetId } from "@vrmstage/project-schema";
import {
  DEFAULT_CUSTOM_FRAGMENT_GLSL,
  DEFAULT_CUSTOM_VERTEX_GLSL
} from "@vrmstage/engine-core";

const SHADER_PRESETS: { id: ShaderPresetId; label: string }[] = [
  { id: "original", label: "Original (MToon / PBR)" },
  { id: "rim_glow", label: "Rim Glow Anime" },
  { id: "hologram", label: "Holograma Sci-Fi" },
  { id: "neon_emissive", label: "Neón Emisivo" },
  { id: "crystal_ghost", label: "Cristal / Fantasma" },
  { id: "toon_flat", label: "Toon Estilizado" },
  { id: "custom_glsl", label: "Custom GLSL (Código)" }
];

interface Props {
  value: ShaderOverrideConfig;
  onChange: (next: ShaderOverrideConfig) => void;
  title?: string;
}

export const ShaderEditorBlock: React.FC<Props> = ({ value, onChange, title = "Shader / Material" }) => {
  const update = (patch: Partial<ShaderOverrideConfig>) => onChange({ ...value, ...patch });

  return (
    <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
          {title}
        </span>
      </div>

      <select
        className="studio-input"
        value={value.preset}
        onChange={(e) => {
          const preset = e.target.value as ShaderPresetId;
          update({
            preset,
            customFragmentGlsl:
              preset === "custom_glsl" && !value.customFragmentGlsl
                ? DEFAULT_CUSTOM_FRAGMENT_GLSL
                : value.customFragmentGlsl,
            customVertexGlsl:
              preset === "custom_glsl" && !value.customVertexGlsl
                ? DEFAULT_CUSTOM_VERTEX_GLSL
                : value.customVertexGlsl
          });
        }}
      >
        {SHADER_PRESETS.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>

      {value.preset !== "original" && (
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center justify-between rounded bg-slate-950/70 px-2 py-1 text-[11px] text-slate-300">
              <span>Primario</span>
              <input
                type="color"
                value={value.color}
                onChange={(e) => update({ color: e.target.value })}
                className="h-5 w-7 cursor-pointer rounded border-0 bg-transparent"
              />
            </label>
            <label className="flex items-center justify-between rounded bg-slate-950/70 px-2 py-1 text-[11px] text-slate-300">
              <span>Secundario</span>
              <input
                type="color"
                value={value.secondaryColor}
                onChange={(e) => update({ secondaryColor: e.target.value })}
                className="h-5 w-7 cursor-pointer rounded border-0 bg-transparent"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <label className="space-y-0.5">
              <div className="flex justify-between text-slate-400">
                <span>Intensidad</span>
                <span>{value.intensity.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={3.5}
                step={0.05}
                value={value.intensity}
                onChange={(e) => update({ intensity: Number(e.target.value) })}
                className="w-full accent-sky-400"
              />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-slate-400">
                <span>Borde Rim</span>
                <span>{value.rimPower.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={6}
                step={0.1}
                value={value.rimPower}
                onChange={(e) => update({ rimPower: Number(e.target.value) })}
                className="w-full accent-sky-400"
              />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-slate-400">
                <span>Opacidad</span>
                <span>{Math.round(value.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.02}
                value={value.opacity}
                onChange={(e) => update({ opacity: Number(e.target.value) })}
                className="w-full accent-sky-400"
              />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-slate-400">
                <span>Velocidad</span>
                <span>{value.speed.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={value.speed}
                onChange={(e) => update({ speed: Number(e.target.value) })}
                className="w-full accent-sky-400"
              />
            </label>
          </div>

          {value.preset === "custom_glsl" && (
            <div className="space-y-1">
              <div className="text-[10px] text-slate-400">
                Fragment Shader GLSL (uniforms: uTime, uColor, uSecondaryColor, uIntensity, uRimPower, uOpacity, uSpeed)
              </div>
              <textarea
                rows={7}
                className="studio-input font-mono text-[10px] leading-relaxed"
                value={value.customFragmentGlsl ?? DEFAULT_CUSTOM_FRAGMENT_GLSL}
                onChange={(e) => update({ customFragmentGlsl: e.target.value })}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
