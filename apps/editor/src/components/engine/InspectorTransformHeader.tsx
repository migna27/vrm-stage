import React, { useEffect, useState } from "react";
import {
  Box,
  ChevronDown,
  ChevronRight,
  Copy,
  Crosshair,
  Lightbulb,
  MapPin,
  Package,
  Sparkles,
  Trash2,
  User
} from "lucide-react";
import type {
  BoneAttachment,
  CharacterInstance,
  SceneCollider,
  SceneDynamicLight,
  SceneProp,
  SceneTrigger,
  Vec3
} from "@vrmstage/project-schema";
import type { EditorGizmoTargetKind } from "../../store/useProjectStore";

interface AxisNumberInputProps {
  label: string;
  value: number;
  step?: number;
  min?: number;
  max?: number;
  tone?: "rose" | "emerald" | "sky" | "amber" | "slate";
  onChange: (next: number) => void;
}

const TONE_LABEL: Record<NonNullable<AxisNumberInputProps["tone"]>, string> = {
  rose: "text-rose-400",
  emerald: "text-emerald-400",
  sky: "text-sky-400",
  amber: "text-amber-300",
  slate: "text-slate-400"
};

const AxisNumberInput: React.FC<AxisNumberInputProps> = ({
  label,
  value,
  step = 0.05,
  min,
  max,
  tone = "slate",
  onChange
}) => {
  const [draft, setDraft] = useState(String(Number(value.toFixed(2))));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(Number(value.toFixed(2))));
    }
  }, [value, focused]);

  const commit = (raw: string) => {
    const parsed = parseFloat(raw);
    if (!Number.isFinite(parsed)) {
      setDraft(String(Number(value.toFixed(2))));
      return;
    }
    const clamped =
      min !== undefined && max !== undefined
        ? Math.min(max, Math.max(min, parsed))
        : min !== undefined
          ? Math.max(min, parsed)
          : max !== undefined
            ? Math.min(max, parsed)
            : parsed;
    onChange(Number(clamped.toFixed(3)));
    setDraft(String(Number(clamped.toFixed(2))));
  };

  return (
    <label className="flex min-w-0 items-center gap-1 rounded border border-[#262d3c] bg-[#0c0f15] px-1.5 py-0.5 focus-within:border-amber-400/60">
      <span className={`shrink-0 font-mono text-[9px] font-bold uppercase ${TONE_LABEL[tone]}`}>
        {label}
      </span>
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={draft}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          commit(draft);
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          const parsed = parseFloat(raw);
          if (Number.isFinite(parsed)) {
            const clamped =
              min !== undefined && max !== undefined
                ? Math.min(max, Math.max(min, parsed))
                : min !== undefined
                  ? Math.max(min, parsed)
                  : max !== undefined
                    ? Math.min(max, parsed)
                    : parsed;
            onChange(Number(clamped.toFixed(3)));
          }
        }}
        className="w-full min-w-0 bg-transparent font-mono text-[10px] text-slate-100 tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
    </label>
  );
};

export interface InspectorTransformHeaderProps {
  targetKind: EditorGizmoTargetKind;
  character: CharacterInstance | null;
  attachment: BoneAttachment | null;
  light: SceneDynamicLight | null;
  collider: SceneCollider | null;
  trigger: SceneTrigger | null;
  propItem: SceneProp | null;
  canDelete: boolean;
  onFocus: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  onUpdateCharacter: (updater: (c: CharacterInstance) => CharacterInstance) => void;
  onUpdateAttachment: (updater: (a: BoneAttachment) => BoneAttachment) => void;
  onUpdateLight: (updater: (l: SceneDynamicLight) => SceneDynamicLight) => void;
  onUpdateCollider: (updater: (c: SceneCollider) => SceneCollider) => void;
  onUpdateTrigger: (updater: (t: SceneTrigger) => SceneTrigger) => void;
  onUpdateProp: (updater: (p: SceneProp) => SceneProp) => void;
}

export const InspectorTransformHeader: React.FC<InspectorTransformHeaderProps> = ({
  targetKind,
  character,
  attachment,
  light,
  collider,
  trigger,
  propItem,
  canDelete,
  onFocus,
  onDuplicate,
  onDelete,
  onUpdateCharacter,
  onUpdateAttachment,
  onUpdateLight,
  onUpdateCollider,
  onUpdateTrigger,
  onUpdateProp
}) => {
  const [expanded, setExpanded] = useState(true);

  const activeObj =
    targetKind === "prop"
      ? propItem
      : targetKind === "trigger"
        ? trigger
        : targetKind === "collider"
          ? collider
          : targetKind === "light"
            ? light
            : targetKind === "attachment"
              ? attachment
              : character;

  if (!activeObj) return null;

  const meta =
    targetKind === "prop"
      ? {
          badge: "PROP",
          className: "bg-violet-500/20 text-violet-300 ring-violet-400/40",
          icon: <Package className="h-3 w-3 text-violet-300" aria-hidden="true" />
        }
      : targetKind === "trigger"
        ? {
            badge: "TRIGGER",
            className: "bg-emerald-500/20 text-emerald-300 ring-emerald-400/40",
            icon: <MapPin className="h-3 w-3 text-emerald-300" aria-hidden="true" />
          }
        : targetKind === "collider"
          ? {
              badge: "COLISIÓN",
              className: "bg-cyan-500/20 text-cyan-300 ring-cyan-400/40",
              icon: <Box className="h-3 w-3 text-cyan-300" aria-hidden="true" />
            }
          : targetKind === "light"
            ? {
                badge: "LUZ",
                className: "bg-amber-400/20 text-amber-200 ring-amber-400/40",
                icon: <Lightbulb className="h-3 w-3 text-amber-300" aria-hidden="true" />
              }
            : targetKind === "attachment"
              ? {
                  badge: "ACCESORIO",
                  className: "bg-amber-500/15 text-amber-200 ring-amber-400/35",
                  icon: <Sparkles className="h-3 w-3 text-amber-300" aria-hidden="true" />
                }
              : {
                  badge: "AVATAR",
                  className: "bg-sky-500/20 text-sky-300 ring-sky-400/40",
                  icon: <User className="h-3 w-3 text-sky-300" aria-hidden="true" />
                };

  const handleNameChange = (nextName: string) => {
    if (targetKind === "prop" && propItem) {
      onUpdateProp((p) => ({ ...p, name: nextName }));
    } else if (targetKind === "trigger" && trigger) {
      onUpdateTrigger((t) => ({ ...t, name: nextName }));
    } else if (targetKind === "collider" && collider) {
      onUpdateCollider((c) => ({ ...c, name: nextName }));
    } else if (targetKind === "light" && light) {
      onUpdateLight((l) => ({ ...l, name: nextName }));
    } else if (targetKind === "attachment" && attachment) {
      onUpdateAttachment((a) => ({ ...a, name: nextName }));
    } else if (targetKind === "character" && character) {
      onUpdateCharacter((c) => ({ ...c, name: nextName }));
    }
  };

  const setVec = (vec: Vec3, axis: 0 | 1 | 2, val: number): Vec3 => {
    const next: Vec3 = [...vec];
    next[axis] = val;
    return next;
  };

  return (
    <section
      aria-label="Transformada del objeto seleccionado"
      className="shrink-0 border-b border-[#242934] bg-[#141821] px-2.5 py-2"
    >
      {/* Object identity & quick actions */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          title={expanded ? "Ocultar transformada" : "Mostrar transformada"}
          className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
        >
          {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </button>

        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[8.5px] font-bold ring-1 ${meta.className}`}
        >
          {meta.icon}
          {meta.badge}
        </span>

        <input
          type="text"
          aria-label="Nombre del objeto seleccionado"
          value={activeObj.name}
          onChange={(e) => handleNameChange(e.target.value)}
          className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-[11px] font-semibold text-slate-100 outline-none hover:border-[#2a3140] focus:border-amber-400/50 focus:bg-[#0c0f15]"
        />

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            title="Enfocar objeto (F)"
            aria-label="Enfocar objeto seleccionado"
            onClick={onFocus}
            className="engine-tool-btn p-1 text-slate-300"
          >
            <Crosshair className="h-3 w-3 text-sky-400" aria-hidden="true" />
          </button>
          {onDuplicate && (
            <button
              type="button"
              title="Duplicar (Ctrl+D)"
              aria-label="Duplicar objeto seleccionado"
              onClick={onDuplicate}
              className="engine-tool-btn p-1 text-slate-300"
            >
              <Copy className="h-3 w-3 text-emerald-400" aria-hidden="true" />
            </button>
          )}
          {onDelete && canDelete && (
            <button
              type="button"
              title="Eliminar objeto (Supr)"
              aria-label="Eliminar objeto seleccionado"
              onClick={onDelete}
              className="engine-tool-btn p-1 text-slate-400 hover:text-rose-300"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Numeric Transform controls */}
      {expanded && (
        <div className="mt-2 space-y-1.5 text-[9.5px]">
          {targetKind === "character" && character && (
            <>
              <div className="grid grid-cols-[44px_1fr_1fr_1fr] items-center gap-1">
                <span className="text-slate-500">Pos.</span>
                <AxisNumberInput label="X" tone="rose" value={character.position[0]} onChange={(v) => onUpdateCharacter((c) => ({ ...c, position: setVec(c.position, 0, v) }))} />
                <AxisNumberInput label="Y" tone="emerald" value={character.position[1]} onChange={(v) => onUpdateCharacter((c) => ({ ...c, position: setVec(c.position, 1, v) }))} />
                <AxisNumberInput label="Z" tone="sky" value={character.position[2]} onChange={(v) => onUpdateCharacter((c) => ({ ...c, position: setVec(c.position, 2, v) }))} />
              </div>
              <div className="grid grid-cols-[44px_1fr_1fr] items-center gap-1">
                <span className="text-slate-500">Rot/Esc</span>
                <AxisNumberInput label="RY" tone="emerald" step={1} value={character.rotationYDeg} onChange={(v) => onUpdateCharacter((c) => ({ ...c, rotationYDeg: Math.round(v) }))} />
                <AxisNumberInput label="S" tone="amber" step={0.05} min={0.1} max={5} value={character.scale} onChange={(v) => onUpdateCharacter((c) => ({ ...c, scale: Math.max(0.1, v) }))} />
              </div>
            </>
          )}

          {targetKind === "attachment" && attachment && (
            <>
              <div className="grid grid-cols-[44px_1fr_1fr_1fr] items-center gap-1">
                <span className="text-slate-500">Pos.</span>
                <AxisNumberInput label="X" tone="rose" step={0.02} value={attachment.position[0]} onChange={(v) => onUpdateAttachment((a) => ({ ...a, position: setVec(a.position, 0, v) }))} />
                <AxisNumberInput label="Y" tone="emerald" step={0.02} value={attachment.position[1]} onChange={(v) => onUpdateAttachment((a) => ({ ...a, position: setVec(a.position, 1, v) }))} />
                <AxisNumberInput label="Z" tone="sky" step={0.02} value={attachment.position[2]} onChange={(v) => onUpdateAttachment((a) => ({ ...a, position: setVec(a.position, 2, v) }))} />
              </div>
              <div className="grid grid-cols-[44px_1fr_1fr_1fr] items-center gap-1">
                <span className="text-slate-500">Rot°</span>
                <AxisNumberInput label="X" tone="rose" step={1} value={attachment.rotationDeg[0]} onChange={(v) => onUpdateAttachment((a) => ({ ...a, rotationDeg: setVec(a.rotationDeg, 0, v) }))} />
                <AxisNumberInput label="Y" tone="emerald" step={1} value={attachment.rotationDeg[1]} onChange={(v) => onUpdateAttachment((a) => ({ ...a, rotationDeg: setVec(a.rotationDeg, 1, v) }))} />
                <AxisNumberInput label="Z" tone="sky" step={1} value={attachment.rotationDeg[2]} onChange={(v) => onUpdateAttachment((a) => ({ ...a, rotationDeg: setVec(a.rotationDeg, 2, v) }))} />
              </div>
              <div className="grid grid-cols-[44px_1fr_1fr_1fr] items-center gap-1">
                <span className="text-slate-500">Esc.</span>
                <AxisNumberInput label="X" tone="rose" step={0.05} min={0.05} value={attachment.scale[0]} onChange={(v) => onUpdateAttachment((a) => ({ ...a, scale: setVec(a.scale, 0, Math.max(0.05, v)) }))} />
                <AxisNumberInput label="Y" tone="emerald" step={0.05} min={0.05} value={attachment.scale[1]} onChange={(v) => onUpdateAttachment((a) => ({ ...a, scale: setVec(a.scale, 1, Math.max(0.05, v)) }))} />
                <AxisNumberInput label="Z" tone="sky" step={0.05} min={0.05} value={attachment.scale[2]} onChange={(v) => onUpdateAttachment((a) => ({ ...a, scale: setVec(a.scale, 2, Math.max(0.05, v)) }))} />
              </div>
            </>
          )}

          {targetKind === "light" && light && (
            <>
              <div className="grid grid-cols-[44px_1fr_1fr_1fr] items-center gap-1">
                <span className="text-slate-500">Pos.</span>
                <AxisNumberInput label="X" tone="rose" value={light.position[0]} onChange={(v) => onUpdateLight((l) => ({ ...l, position: setVec(l.position, 0, v) }))} />
                <AxisNumberInput label="Y" tone="emerald" value={light.position[1]} onChange={(v) => onUpdateLight((l) => ({ ...l, position: setVec(l.position, 1, v) }))} />
                <AxisNumberInput label="Z" tone="sky" value={light.position[2]} onChange={(v) => onUpdateLight((l) => ({ ...l, position: setVec(l.position, 2, v) }))} />
              </div>
              <div className="grid grid-cols-[44px_1fr_1fr] items-center gap-1">
                <span className="text-slate-500">Luz</span>
                <AxisNumberInput label="INT" tone="amber" step={0.1} min={0} max={20} value={light.intensity} onChange={(v) => onUpdateLight((l) => ({ ...l, intensity: Math.max(0, v) }))} />
                <AxisNumberInput label="DIST" tone="slate" step={0.5} min={0.5} max={40} value={light.distance} onChange={(v) => onUpdateLight((l) => ({ ...l, distance: Math.max(0.5, v) }))} />
              </div>
            </>
          )}

          {targetKind === "collider" && collider && (
            <>
              <div className="grid grid-cols-[44px_1fr_1fr_1fr] items-center gap-1">
                <span className="text-slate-500">Pos.</span>
                <AxisNumberInput label="X" tone="rose" value={collider.position[0]} onChange={(v) => onUpdateCollider((c) => ({ ...c, position: setVec(c.position, 0, v) }))} />
                <AxisNumberInput label="Y" tone="emerald" value={collider.position[1]} onChange={(v) => onUpdateCollider((c) => ({ ...c, position: setVec(c.position, 1, v) }))} />
                <AxisNumberInput label="Z" tone="sky" value={collider.position[2]} onChange={(v) => onUpdateCollider((c) => ({ ...c, position: setVec(c.position, 2, v) }))} />
              </div>
              {collider.shape === "sphere" ? (
                <div className="grid grid-cols-[44px_1fr] items-center gap-1">
                  <span className="text-slate-500">Diam.</span>
                  <AxisNumberInput
                    label="Ø"
                    tone="sky"
                    step={0.1}
                    min={0.4}
                    value={collider.size[0]}
                    onChange={(v) => onUpdateCollider((c) => ({ ...c, size: [Math.max(0.4, v), Math.max(0.4, v), Math.max(0.4, v)] }))}
                  />
                </div>
              ) : (
                <div className="grid grid-cols-[44px_1fr_1fr_1fr] items-center gap-1">
                  <span className="text-slate-500">Tam.</span>
                  <AxisNumberInput label="W" tone="rose" step={0.1} min={0.1} value={collider.size[0]} onChange={(v) => onUpdateCollider((c) => ({ ...c, size: setVec(c.size, 0, Math.max(0.1, v)) }))} />
                  <AxisNumberInput label="H" tone="emerald" step={0.1} min={0.1} value={collider.size[1]} onChange={(v) => onUpdateCollider((c) => ({ ...c, size: setVec(c.size, 1, Math.max(0.1, v)) }))} />
                  <AxisNumberInput label="D" tone="sky" step={0.1} min={0.1} value={collider.size[2]} onChange={(v) => onUpdateCollider((c) => ({ ...c, size: setVec(c.size, 2, Math.max(0.1, v)) }))} />
                </div>
              )}
            </>
          )}

          {targetKind === "prop" && propItem && (
            <>
              <div className="grid grid-cols-[44px_1fr_1fr_1fr] items-center gap-1">
                <span className="text-slate-500">Pos.</span>
                <AxisNumberInput label="X" tone="rose" value={propItem.position[0]} onChange={(v) => onUpdateProp((p) => ({ ...p, position: setVec(p.position, 0, v) }))} />
                <AxisNumberInput label="Y" tone="emerald" value={propItem.position[1]} onChange={(v) => onUpdateProp((p) => ({ ...p, position: setVec(p.position, 1, v) }))} />
                <AxisNumberInput label="Z" tone="sky" value={propItem.position[2]} onChange={(v) => onUpdateProp((p) => ({ ...p, position: setVec(p.position, 2, v) }))} />
              </div>
              <div className="grid grid-cols-[44px_1fr_1fr_1fr] items-center gap-1">
                <span className="text-slate-500">Rot°</span>
                <AxisNumberInput label="X" tone="rose" step={1} value={propItem.rotationDeg[0]} onChange={(v) => onUpdateProp((p) => ({ ...p, rotationDeg: setVec(p.rotationDeg, 0, v) }))} />
                <AxisNumberInput label="Y" tone="emerald" step={1} value={propItem.rotationDeg[1]} onChange={(v) => onUpdateProp((p) => ({ ...p, rotationDeg: setVec(p.rotationDeg, 1, v) }))} />
                <AxisNumberInput label="Z" tone="sky" step={1} value={propItem.rotationDeg[2]} onChange={(v) => onUpdateProp((p) => ({ ...p, rotationDeg: setVec(p.rotationDeg, 2, v) }))} />
              </div>
              <div className="grid grid-cols-[44px_1fr_1fr_1fr] items-center gap-1">
                <span className="text-slate-500">Esc.</span>
                <AxisNumberInput label="X" tone="rose" step={0.05} min={0.05} value={propItem.scale[0]} onChange={(v) => onUpdateProp((p) => ({ ...p, scale: setVec(p.scale, 0, Math.max(0.05, v)) }))} />
                <AxisNumberInput label="Y" tone="emerald" step={0.05} min={0.05} value={propItem.scale[1]} onChange={(v) => onUpdateProp((p) => ({ ...p, scale: setVec(p.scale, 1, Math.max(0.05, v)) }))} />
                <AxisNumberInput label="Z" tone="sky" step={0.05} min={0.05} value={propItem.scale[2]} onChange={(v) => onUpdateProp((p) => ({ ...p, scale: setVec(p.scale, 2, Math.max(0.05, v)) }))} />
              </div>
            </>
          )}

          {targetKind === "trigger" && trigger && (
            <>
              <div className="grid grid-cols-[44px_1fr_1fr_1fr] items-center gap-1">
                <span className="text-slate-500">Pos.</span>
                <AxisNumberInput label="X" tone="rose" value={trigger.position[0]} onChange={(v) => onUpdateTrigger((t) => ({ ...t, position: setVec(t.position, 0, v) }))} />
                <AxisNumberInput label="Y" tone="emerald" value={trigger.position[1]} onChange={(v) => onUpdateTrigger((t) => ({ ...t, position: setVec(t.position, 1, v) }))} />
                <AxisNumberInput label="Z" tone="sky" value={trigger.position[2]} onChange={(v) => onUpdateTrigger((t) => ({ ...t, position: setVec(t.position, 2, v) }))} />
              </div>
              <div className="grid grid-cols-[44px_1fr_1fr] items-center gap-1">
                <span className="text-slate-500">Zona</span>
                <AxisNumberInput label="R" tone="emerald" step={0.1} min={0.3} max={12} value={trigger.radius} onChange={(v) => onUpdateTrigger((t) => ({ ...t, radius: Math.max(0.3, v) }))} />
                <select
                  aria-label="Modo del trigger"
                  value={trigger.kind}
                  onChange={(e) =>
                    onUpdateTrigger((t) => ({
                      ...t,
                      kind: e.target.value as SceneTrigger["kind"]
                    }))
                  }
                  className="rounded border border-[#262d3c] bg-[#0c0f15] px-1.5 py-0.5 text-[9.5px] text-slate-200 outline-none focus:border-amber-400/60"
                >
                  <option value="interact">Interactuar [E]</option>
                  <option value="enter">Al entrar</option>
                </select>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
};
