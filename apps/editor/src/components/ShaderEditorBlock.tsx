import React from "react";
import { Palette } from "lucide-react";
import type { ShaderOverrideConfig, ShaderPresetId } from "@vrmstage/project-schema";
import {
  DEFAULT_CUSTOM_FRAGMENT_GLSL,
  DEFAULT_CUSTOM_VERTEX_GLSL
} from "@vrmstage/engine-core";
import { StudioCard, StudioColorPicker, StudioSectionTitle, StudioSlider } from "./ui/StudioPrimitives";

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
    <StudioCard className="p-2.5">
      <StudioSectionTitle icon={<Palette className="h-3.5 w-3.5" />} title={title} accent="sky" />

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
            <div className="rounded bg-slate-950/70 px-2 py-1">
              <StudioColorPicker
                label="Primario"
                value={value.color}
                onChange={(color) => update({ color })}
              />
            </div>
            <div className="rounded bg-slate-950/70 px-2 py-1">
              <StudioColorPicker
                label="Secund."
                value={value.secondaryColor}
                onChange={(secondaryColor) => update({ secondaryColor })}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <StudioSlider
              label="Intensidad"
              value={value.intensity}
              min={0.1}
              max={3.5}
              step={0.05}
              onChange={(intensity) => update({ intensity })}
            />
            <StudioSlider
              label="Borde Rim"
              value={value.rimPower}
              min={0.5}
              max={6}
              step={0.1}
              formatValue={(v) => v.toFixed(1)}
              onChange={(rimPower) => update({ rimPower })}
            />
            <StudioSlider
              label="Opacidad"
              value={value.opacity}
              min={0.1}
              max={1}
              step={0.02}
              formatValue={(v) => `${Math.round(v * 100)}%`}
              onChange={(opacity) => update({ opacity })}
            />
            <StudioSlider
              label="Velocidad"
              value={value.speed}
              min={0}
              max={5}
              step={0.1}
              formatValue={(v) => v.toFixed(1)}
              onChange={(speed) => update({ speed })}
            />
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
    </StudioCard>
  );
};
