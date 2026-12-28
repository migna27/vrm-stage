import React, { useRef, useState } from "react";
import {
  Bone,
  Eye,
  EyeOff,
  Flame,
  Lightbulb,
  Plus,
  RotateCcw,
  Smile,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Wind
} from "lucide-react";
import {
  DEFAULT_SHADER_OVERRIDE,
  DEFAULT_SPRING_PHYSICS,
  POSE_EDITABLE_BONES,
  POSE_PRESET_LIST,
  VRM_BONE_LIST,
  type BoneAttachment,
  type BuiltinAccessoryId,
  type ExpressionPresetName,
  type ParticlePresetId,
  type Vec3,
  type VrmBoneName
} from "@vrmstage/project-schema";
import { BUILTIN_ACCESSORY_LIST, PROCEDURAL_ANIM_LIST } from "@vrmstage/engine-core";
import {
  createDefaultBoneAttachment,
  useProjectStore
} from "../store/useProjectStore";
import { PlatformBridge } from "../platform/PlatformBridge";
import { ShaderEditorBlock } from "./ShaderEditorBlock";
import {
  StudioCard,
  StudioColorPicker,
  StudioSectionTitle,
  StudioSegmentedControl,
  StudioSlider,
  Vec3ControlGroup
} from "./ui/StudioPrimitives";

const EXPRESSIONS: { id: ExpressionPresetName; label: string }[] = [
  { id: "neutral", label: "Neutral" },
  { id: "happy", label: "Feliz" },
  { id: "surprised", label: "Sorpresa" },
  { id: "relaxed", label: "Relajado" },
  { id: "sad", label: "Triste" },
  { id: "angry", label: "Enojado" }
];

export const CharacterStudioPanel: React.FC = () => {
  const {
    project,
    selectedCharacterId,
    selectedAttachmentId,
    setSelectedCharacterId,
    setSelectedAttachmentId,
    addCharacter,
    updateCharacter,
    removeCharacter,
    addAttachment,
    updateAttachment,
    removeAttachment,
    addAsset,
    setActiveTab,
    setStatusMessage
  } = useProjectStore();

  const [subSection, setSubSection] = useState<"attachments" | "avatar" | "expressions" | "poses">("attachments");
  const [newPropId, setNewPropId] = useState<BuiltinAccessoryId>("wings");
  const [newPresetName, setNewPresetName] = useState("");
  const [selectedPoseBone, setSelectedPoseBone] = useState<VrmBoneName>("rightUpperArm");
  const [newPoseName, setNewPoseName] = useState("");
  const vrmInputRef = useRef<HTMLInputElement>(null);
  const glbInputRef = useRef<HTMLInputElement>(null);

  const activeScene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  const characters = activeScene?.characters ?? [];
  const character = characters.find((c) => c.id === selectedCharacterId) ?? characters[0];
  const selectedAttachment = character?.attachments.find((a) => a.id === selectedAttachmentId) ?? null;

  const vrmAssets = project.assets.filter((a) => a.kind === "vrm");
  const glbAssets = project.assets.filter((a) => a.kind === "glb");
  const vrmaAssets = project.assets.filter((a) => a.kind === "vrma");

  const handleQuickImportVrm = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !character) return;
    const entry = PlatformBridge.fileToAssetEntry(file, "vrm");
    addAsset(entry, file);
    updateCharacter(character.id, (c) => ({ ...c, assetId: entry.id }));
    setStatusMessage(`Modelo VRM cargado: ${file.name}`);
    e.target.value = "";
  };

  const handleQuickImportGlbAttachment = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !character) return;
    const entry = PlatformBridge.fileToAssetEntry(file, "glb");
    addAsset(entry, file);
    const att = createDefaultBoneAttachment({
      name: file.name.replace(/\.(glb|gltf)$/i, ""),
      bone: "head",
      kind: "glb_asset",
      assetId: entry.id,
      position: [0, 0.2, 0]
    });
    addAttachment(character.id, att);
    setStatusMessage(`Accesorio GLB acoplado al hueso 'head': ${file.name}`);
    e.target.value = "";
  };

  const handleAddBuiltinProp = () => {
    if (!character) return;
    const meta = BUILTIN_ACCESSORY_LIST.find((p) => p.id === newPropId) ?? BUILTIN_ACCESSORY_LIST[0];
    const att = createDefaultBoneAttachment({
      name: meta.label,
      bone: meta.defaultBone,
      kind: "builtin_prop",
      builtinProp: meta.id,
      position: [...meta.defaultPos],
      shaderOverride: {
        ...DEFAULT_SHADER_OVERRIDE,
        preset: "rim_glow",
        color: "#38bdf8",
        secondaryColor: "#c084fc",
        intensity: 1.35
      },
      physics: {
        ...DEFAULT_SPRING_PHYSICS,
        enabled: meta.id === "cape_ribbon" || meta.id === "wings" || meta.id === "halo"
      }
    });
    addAttachment(character.id, att);
  };

  const handleAddBoneParticles = () => {
    if (!character) return;
    const att = createDefaultBoneAttachment({
      name: "Aura / Partículas",
      bone: "rightHand",
      kind: "particles",
      position: [0, 0.06, 0],
      particles: {
        preset: "fire",
        color: "#f97316",
        secondaryColor: "#facc15",
        count: 48,
        size: 0.06,
        speed: 0.9,
        spread: 0.16,
        gravity: 0.15,
        opacity: 0.9
      }
    });
    addAttachment(character.id, att);
  };

  const handleAddBoneLight = () => {
    if (!character) return;
    const att = createDefaultBoneAttachment({
      name: "Luz en Hueso",
      bone: "leftHand",
      kind: "light",
      position: [0, 0.08, 0.05],
      light: {
        kind: "point",
        color: "#38bdf8",
        intensity: 2.4,
        distance: 6
      }
    });
    addAttachment(character.id, att);
  };

  const updateVec3 = (
    att: BoneAttachment,
    field: "position" | "rotationDeg" | "scale",
    axis: 0 | 1 | 2,
    val: number
  ) => {
    if (!character) return;
    const next: [number, number, number] = [...att[field]];
    next[axis] = val;
    updateAttachment(character.id, att.id, (prev) => ({ ...prev, [field]: next }));
  };

  if (!character) {
    return (
      <div className="p-4 text-center">
        <p className="mb-3 text-xs text-slate-400">No hay personajes en esta escena.</p>
        <button className="studio-btn-primary" onClick={() => addCharacter()}>
          <UserPlus className="h-3.5 w-3.5" /> Crear Personaje
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-3 p-3">
      {/* Character Selector Header */}
      <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
        <div className="flex items-center gap-1.5">
          <select
            className="studio-input flex-1 font-medium"
            value={character.id}
            onChange={(e) => setSelectedCharacterId(e.target.value)}
          >
            {characters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.assetId === "builtin:demo-humanoid" ? "Demo" : "VRM"})
              </option>
            ))}
          </select>
          <button
            className="studio-btn"
            title="Añadir nuevo personaje"
            onClick={() => addCharacter()}
          >
            <UserPlus className="h-3.5 w-3.5 text-sky-400" />
          </button>
          {characters.length > 1 && (
            <button
              className="studio-btn"
              title="Eliminar personaje"
              onClick={() => removeCharacter(character.id)}
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-400" />
            </button>
          )}
        </div>

        {/* Fast VRM model picker */}
        <div className="flex items-center gap-1.5">
          <select
            className="studio-input flex-1"
            value={character.assetId}
            onChange={(e) =>
              updateCharacter(character.id, (c) => ({ ...c, assetId: e.target.value }))
            }
          >
            <option value="builtin:demo-humanoid">Avatar Demo Incluido</option>
            {vrmAssets.map((a) => (
              <option key={a.id} value={a.id}>
                VRM: {a.name}
              </option>
            ))}
          </select>
          <input
            ref={vrmInputRef}
            type="file"
            accept=".vrm"
            className="hidden"
            onChange={handleQuickImportVrm}
          />
          <button
            className="studio-btn-primary shrink-0"
            onClick={() => vrmInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" /> .VRM
          </button>
        </div>

        <button
          type="button"
          className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-[10.5px] font-medium text-sky-200 transition hover:border-sky-400/60 hover:bg-sky-500/20"
          onClick={() => setActiveTab("assets")}
        >
          <Sparkles className="h-3 w-3 text-sky-400" />
          Explorar Presets VRM Libres (Seed-san, CC0, MIT)
        </button>

        {/* Character Studio Sub-navigation */}
        <StudioSegmentedControl
          size="sm"
          value={subSection}
          onChange={setSubSection}
          options={[
            { id: "attachments", label: `Huesos (${character.attachments.length})` },
            { id: "avatar", label: "Avatar" },
            { id: "expressions", label: "Caras" },
            { id: "poses", label: "Poses" }
          ]}
        />
      </div>

      {/* SUBSECTION 1: BONE ATTACHMENTS (Priority feature!) */}
      {subSection === "attachments" && (
        <div className="flex-1 space-y-3 overflow-y-auto pr-0.5">
          {/* Quick Add Bar */}
          <StudioCard variant="sky" className="p-2.5">
            <StudioSectionTitle
              icon={<Bone className="h-3.5 w-3.5" />}
              title="Acoplar Recurso a un Hueso VRM"
              accent="sky"
            />

            <div className="flex gap-1.5">
              <select
                className="studio-input flex-1"
                value={newPropId}
                onChange={(e) => setNewPropId(e.target.value as BuiltinAccessoryId)}
              >
                {BUILTIN_ACCESSORY_LIST.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label} ({item.defaultBone})
                  </option>
                ))}
              </select>
              <button className="studio-btn-primary shrink-0" onClick={handleAddBuiltinProp}>
                <Plus className="h-3.5 w-3.5" /> Accesorio
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <input
                ref={glbInputRef}
                type="file"
                accept=".glb,.gltf"
                className="hidden"
                onChange={handleQuickImportGlbAttachment}
              />
              <button className="studio-btn" onClick={() => glbInputRef.current?.click()}>
                <Upload className="h-3.5 w-3.5 text-emerald-400" /> + .GLB
              </button>
              <button className="studio-btn" onClick={handleAddBoneParticles}>
                <Flame className="h-3.5 w-3.5 text-amber-400" /> + Partículas
              </button>
              <button className="studio-btn" onClick={handleAddBoneLight}>
                <Lightbulb className="h-3.5 w-3.5 text-cyan-300" /> + Luz
              </button>
            </div>
          </StudioCard>

          {/* Attachments List */}
          <div className="space-y-1.5">
            {character.attachments.length === 0 && (
              <div className="rounded-lg border border-dashed border-slate-700 p-3 text-center text-[11px] text-slate-400">
                Aún no hay accesorios acoplados. Agrega alas, espada, modelos .glb, partículas o luces a cualquier hueso.
              </div>
            )}
            {character.attachments.map((att) => {
              const selected = att.id === selectedAttachment?.id;
              return (
                <div
                  key={att.id}
                  onClick={() => setSelectedAttachmentId(att.id)}
                  className={`flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition ${
                    selected
                      ? "border-sky-400/70 bg-sky-500/15"
                      : "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-100">{att.name}</div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-sky-300">
                        {att.bone}
                      </span>
                      <span>{att.kind}</span>
                      {att.physics?.enabled && (
                        <span className="text-emerald-400">• Física</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateAttachment(character.id, att.id, (prev) => ({
                          ...prev,
                          visible: !prev.visible
                        }));
                      }}
                    >
                      {att.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeAttachment(character.id, att.id);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Selected Attachment Inspector */}
          {selectedAttachment && (
            <div className="space-y-3 rounded-xl border border-slate-700/80 bg-slate-900/80 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-sky-300">
                  Inspector: {selectedAttachment.name}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Nombre</span>
                  <input
                    className="studio-input"
                    value={selectedAttachment.name}
                    onChange={(e) =>
                      updateAttachment(character.id, selectedAttachment.id, (p) => ({
                        ...p,
                        name: e.target.value
                      }))
                    }
                  />
                </label>
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Hueso VRM</span>
                  <select
                    className="studio-input"
                    value={selectedAttachment.bone}
                    onChange={(e) =>
                      updateAttachment(character.id, selectedAttachment.id, (p) => ({
                        ...p,
                        bone: e.target.value as VrmBoneName
                      }))
                    }
                  >
                    {VRM_BONE_LIST.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {selectedAttachment.kind === "glb_asset" && (
                <label className="block space-y-1 text-[11px] text-slate-400">
                  <span>Recurso .GLB</span>
                  <select
                    className="studio-input"
                    value={selectedAttachment.assetId ?? ""}
                    onChange={(e) =>
                      updateAttachment(character.id, selectedAttachment.id, (p) => ({
                        ...p,
                        assetId: e.target.value
                      }))
                    }
                  >
                    <option value="">Selecciona un .glb de Recursos...</option>
                    {glbAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {/* Position / Rotation / Scale */}
              <div className="space-y-2 rounded-lg bg-slate-950/70 p-2 text-[11px]">
                <Vec3ControlGroup
                  label="Posición local (X / Y / Z)"
                  value={selectedAttachment.position}
                  step={0.02}
                  onChange={(axis, val) => updateVec3(selectedAttachment, "position", axis, val)}
                />

                <Vec3ControlGroup
                  label="Rotación (°)"
                  value={selectedAttachment.rotationDeg}
                  step={2}
                  onChange={(axis, val) => updateVec3(selectedAttachment, "rotationDeg", axis, val)}
                />

                <StudioSlider
                  label="Escala uniforme"
                  value={selectedAttachment.scale[0]}
                  min={0.1}
                  max={3.0}
                  step={0.05}
                  accent="emerald"
                  formatValue={(v) => `${v.toFixed(2)}x`}
                  onChange={(s) =>
                    updateAttachment(character.id, selectedAttachment.id, (p) => ({
                      ...p,
                      scale: [s, s, s]
                    }))
                  }
                />
              </div>

              {/* Spring Secondary Physics for Attachment */}
              {(selectedAttachment.kind === "builtin_prop" || selectedAttachment.kind === "glb_asset") && (
                <>
                  <StudioCard variant="emerald" className="p-2.5 text-[11px]">
                    <label className="flex cursor-pointer items-center justify-between font-semibold text-emerald-300">
                      <span className="flex items-center gap-1.5">
                        <Wind className="h-3.5 w-3.5" /> Física de Resorte (Spring/Jiggle)
                      </span>
                      <input
                        type="checkbox"
                        checked={Boolean(selectedAttachment.physics?.enabled)}
                        onChange={(e) =>
                          updateAttachment(character.id, selectedAttachment.id, (p) => ({
                            ...p,
                            physics: {
                              ...(p.physics ?? DEFAULT_SPRING_PHYSICS),
                              enabled: e.target.checked
                            }
                          }))
                        }
                        className="accent-emerald-400"
                      />
                    </label>
                    {selectedAttachment.physics?.enabled && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <StudioSlider
                          label="Rigidez"
                          value={selectedAttachment.physics.stiffness}
                          min={2}
                          max={40}
                          step={1}
                          accent="emerald"
                          formatValue={(v) => `${Math.round(v)}`}
                          onChange={(stiffness) =>
                            updateAttachment(character.id, selectedAttachment.id, (p) => ({
                              ...p,
                              physics: {
                                ...(p.physics ?? DEFAULT_SPRING_PHYSICS),
                                stiffness
                              }
                            }))
                          }
                        />
                        <StudioSlider
                          label="Viento"
                          value={selectedAttachment.physics.windScale}
                          min={0}
                          max={2.5}
                          step={0.1}
                          accent="emerald"
                          formatValue={(v) => v.toFixed(1)}
                          onChange={(windScale) =>
                            updateAttachment(character.id, selectedAttachment.id, (p) => ({
                              ...p,
                              physics: {
                                ...(p.physics ?? DEFAULT_SPRING_PHYSICS),
                                windScale
                              }
                            }))
                          }
                        />
                      </div>
                    )}
                  </StudioCard>

                  <ShaderEditorBlock
                    title="Shader del Accesorio"
                    value={selectedAttachment.shaderOverride ?? DEFAULT_SHADER_OVERRIDE}
                    onChange={(shaderOverride) =>
                      updateAttachment(character.id, selectedAttachment.id, (p) => ({
                        ...p,
                        shaderOverride
                      }))
                    }
                  />
                </>
              )}

              {/* Bone Particle Emitter Controls */}
              {selectedAttachment.kind === "particles" && selectedAttachment.particles && (
                <StudioCard variant="amber" className="p-2.5 text-[11px]">
                  <StudioSectionTitle
                    icon={<Flame className="h-3.5 w-3.5" />}
                    title="Emisor de Partículas en Hueso"
                    accent="amber"
                  />
                  <select
                    className="studio-input"
                    value={selectedAttachment.particles.preset}
                    onChange={(e) =>
                      updateAttachment(character.id, selectedAttachment.id, (p) => ({
                        ...p,
                        particles: {
                          ...p.particles!,
                          preset: e.target.value as ParticlePresetId
                        }
                      }))
                    }
                  >
                    <option value="sparkles">Chispas Mágicas (Sparkles)</option>
                    <option value="fire">Fuego / Flama (Fire)</option>
                    <option value="aura">Aura Ascendente (Aura)</option>
                    <option value="sakura">Pétalos (Sakura)</option>
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded bg-slate-950/70 px-2 py-1">
                      <StudioColorPicker
                        label="Color 1"
                        value={selectedAttachment.particles.color}
                        onChange={(color) =>
                          updateAttachment(character.id, selectedAttachment.id, (p) => ({
                            ...p,
                            particles: { ...p.particles!, color }
                          }))
                        }
                      />
                    </div>
                    <div className="rounded bg-slate-950/70 px-2 py-1">
                      <StudioColorPicker
                        label="Color 2"
                        value={selectedAttachment.particles.secondaryColor}
                        onChange={(secondaryColor) =>
                          updateAttachment(character.id, selectedAttachment.id, (p) => ({
                            ...p,
                            particles: { ...p.particles!, secondaryColor }
                          }))
                        }
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <StudioSlider
                      label="Cantidad"
                      value={selectedAttachment.particles.count}
                      min={10}
                      max={160}
                      step={1}
                      accent="amber"
                      formatValue={(v) => `${Math.round(v)}`}
                      onChange={(count) =>
                        updateAttachment(character.id, selectedAttachment.id, (p) => ({
                          ...p,
                          particles: { ...p.particles!, count }
                        }))
                      }
                    />
                    <StudioSlider
                      label="Tamaño"
                      value={selectedAttachment.particles.size}
                      min={0.02}
                      max={0.2}
                      step={0.005}
                      accent="amber"
                      formatValue={(v) => v.toFixed(3)}
                      onChange={(size) =>
                        updateAttachment(character.id, selectedAttachment.id, (p) => ({
                          ...p,
                          particles: { ...p.particles!, size }
                        }))
                      }
                    />
                  </div>
                </StudioCard>
              )}

              {/* Bone Light Controls */}
              {selectedAttachment.kind === "light" && selectedAttachment.light && (
                <StudioCard variant="sky" className="p-2.5 text-[11px]">
                  <StudioSectionTitle
                    icon={<Lightbulb className="h-3.5 w-3.5" />}
                    title="Luz Dinámica Acoplada"
                    accent="sky"
                  />
                  <StudioColorPicker
                    label="Color de Luz"
                    value={selectedAttachment.light.color}
                    onChange={(color) =>
                      updateAttachment(character.id, selectedAttachment.id, (p) => ({
                        ...p,
                        light: { ...p.light!, color }
                      }))
                    }
                  />
                  <StudioSlider
                    label="Intensidad"
                    value={selectedAttachment.light.intensity}
                    min={0.2}
                    max={8}
                    step={0.1}
                    formatValue={(v) => v.toFixed(1)}
                    onChange={(intensity) =>
                      updateAttachment(character.id, selectedAttachment.id, (p) => ({
                        ...p,
                        light: { ...p.light!, intensity }
                      }))
                    }
                  />
                </StudioCard>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUBSECTION 2: AVATAR TRANSFORM, SPRINGBONES & CHARACTER SHADER */}
      {subSection === "avatar" && (
        <div className="flex-1 space-y-3 overflow-y-auto pr-0.5">
          <StudioCard className="text-xs">
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Nombre del Personaje</span>
              <input
                className="studio-input"
                value={character.name}
                onChange={(e) =>
                  updateCharacter(character.id, (c) => ({ ...c, name: e.target.value }))
                }
              />
            </label>

            <Vec3ControlGroup
              label="Posición en escena (X / Y / Z)"
              value={character.position}
              step={0.1}
              onChange={(axis, val) =>
                updateCharacter(character.id, (c) => {
                  const pos: [number, number, number] = [...c.position];
                  pos[axis] = val;
                  return { ...c, position: pos };
                })
              }
            />

            <div className="grid grid-cols-2 gap-2">
              <StudioSlider
                label="Rotación Y"
                value={character.rotationYDeg}
                min={-180}
                max={180}
                step={1}
                formatValue={(v) => `${Math.round(v)}°`}
                onChange={(rotationYDeg) =>
                  updateCharacter(character.id, (c) => ({ ...c, rotationYDeg }))
                }
              />
              <StudioSlider
                label="Escala"
                value={character.scale}
                min={0.4}
                max={2.2}
                step={0.05}
                formatValue={(v) => `${v.toFixed(2)}x`}
                onChange={(scale) => updateCharacter(character.id, (c) => ({ ...c, scale }))}
              />
            </div>

            <div className="space-y-1.5 pt-1 text-[11px]">
              <label className="flex cursor-pointer items-center justify-between text-slate-300">
                <span>Mirar hacia la cámara (LookAt VRM)</span>
                <input
                  type="checkbox"
                  checked={character.lookAtCamera}
                  onChange={(e) =>
                    updateCharacter(character.id, (c) => ({ ...c, lookAtCamera: e.target.checked }))
                  }
                  className="accent-sky-400"
                />
              </label>
              <StudioSlider
                label="Viento en SpringBones (pelo/ropa)"
                value={character.springBoneWindScale}
                min={0}
                max={3}
                step={0.1}
                accent="emerald"
                formatValue={(v) => `${v.toFixed(1)}x`}
                onChange={(springBoneWindScale) =>
                  updateCharacter(character.id, (c) => ({ ...c, springBoneWindScale }))
                }
              />
            </div>
          </StudioCard>

          <ShaderEditorBlock
            title="Shader Global del Personaje"
            value={character.shaderOverride}
            onChange={(shaderOverride) =>
              updateCharacter(character.id, (c) => ({ ...c, shaderOverride }))
            }
          />
        </div>
      )}

      {/* SUBSECTION 3: EXPRESSIONS & ANIMATIONS */}
      {subSection === "expressions" && (
        <div className="flex-1 space-y-3 overflow-y-auto pr-0.5">
          <StudioCard>
            <StudioSectionTitle
              icon={<Smile className="h-3.5 w-3.5" />}
              title="Expresiones VRM"
              accent="sky"
            />
            <div className="grid grid-cols-3 gap-1.5">
              {EXPRESSIONS.map((ex) => (
                <button
                  key={ex.id}
                  onClick={() =>
                    updateCharacter(character.id, (c) => ({
                      ...c,
                      expression: ex.id,
                      expressionWeights: ex.id === "neutral" ? {} : { [ex.id]: 0.9 }
                    }))
                  }
                  className={`cursor-pointer rounded-md border px-2 py-1.5 text-[11px] font-medium transition ${
                    character.expression === ex.id
                      ? "border-sky-400 bg-sky-500/20 text-sky-200"
                      : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600"
                  }`}
                >
                  {ex.label}
                </button>
              ))}
            </div>

            {/* Blendshape sliders */}
            <div className="space-y-1.5 pt-2 text-[11px]">
              <div className="text-slate-400">Mezcla de BlendShapes (VRM)</div>
              {(["happy", "angry", "sad", "relaxed", "surprised"] as const).map((key) => {
                const val = character.expressionWeights[key] ?? 0;
                return (
                  <StudioSlider
                    key={key}
                    label={key.charAt(0).toUpperCase() + key.slice(1)}
                    value={val}
                    min={0}
                    max={1}
                    step={0.05}
                    accent="fuchsia"
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(nextVal) =>
                      updateCharacter(character.id, (c) => ({
                        ...c,
                        expressionWeights: {
                          ...c.expressionWeights,
                          [key]: nextVal
                        }
                      }))
                    }
                  />
                );
              })}

              {/* Save Custom Expression Preset */}
              <div className="flex gap-1.5 pt-1">
                <input
                  className="studio-input flex-1"
                  placeholder="Nombre de preset facial..."
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                />
                <button
                  className="studio-btn shrink-0"
                  onClick={() => {
                    if (!newPresetName.trim()) return;
                    updateCharacter(character.id, (c) => ({
                      ...c,
                      customExpressions: [
                        ...c.customExpressions,
                        {
                          id: `expr_${Date.now().toString(36)}`,
                          name: newPresetName.trim(),
                          weights: { ...c.expressionWeights }
                        }
                      ]
                    }));
                    setNewPresetName("");
                  }}
                >
                  Guardar
                </button>
              </div>
              {character.customExpressions.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {character.customExpressions.map((preset) => (
                    <button
                      key={preset.id}
                      className="cursor-pointer rounded-full border border-pink-500/40 bg-pink-500/10 px-2.5 py-0.5 text-[10px] text-pink-200 hover:bg-pink-500/20"
                      onClick={() =>
                        updateCharacter(character.id, (c) => ({
                          ...c,
                          expressionWeights: { ...preset.weights }
                        }))
                      }
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </StudioCard>

          {/* Animations */}
          <StudioCard>
            <StudioSectionTitle
              icon={<Sparkles className="h-3.5 w-3.5" />}
              title="Animación Activa"
              accent="sky"
            />
            <div className="grid grid-cols-2 gap-1.5">
              {PROCEDURAL_ANIM_LIST.map((a) => (
                <button
                  key={a.id}
                  onClick={() => updateCharacter(character.id, (c) => ({ ...c, animation: a.id }))}
                  className={`cursor-pointer rounded-md border px-2 py-1.5 text-left text-[11px] transition ${
                    character.animation === a.id
                      ? "border-sky-400 bg-sky-500/20 text-sky-200"
                      : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600"
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>
            {vrmaAssets.length > 0 && (
              <div className="space-y-1 pt-2">
                <div className="text-[10px] uppercase text-emerald-400">Animaciones .VRMA Importadas</div>
                {vrmaAssets.map((a) => (
                  <button
                    key={a.id}
                    onClick={() =>
                      updateCharacter(character.id, (c) => ({ ...c, animation: `vrma:${a.id}` }))
                    }
                    className={`w-full cursor-pointer rounded-md border px-2.5 py-1.5 text-left text-[11px] ${
                      character.animation === `vrma:${a.id}`
                        ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                        : "border-slate-800 bg-slate-950/60 text-slate-300"
                    }`}
                  >
                    ▶ {a.name}
                  </button>
                ))}
              </div>
            )}
          </StudioCard>
        </div>
      )}

      {/* SUBSECTION 4: BONE POSE STUDIO */}
      {subSection === "poses" && (
        <div className="flex-1 space-y-3 overflow-y-auto pr-0.5">
          <StudioCard variant="sky">
            <StudioSectionTitle
              icon={<Sparkles className="h-3.5 w-3.5" />}
              title="Presets de Pose VRM"
              accent="sky"
              right={
                <button
                  type="button"
                  className="studio-btn py-1 text-[10px]"
                  onClick={() =>
                    updateCharacter(character.id, (c) => ({ ...c, poseOverrides: {} }))
                  }
                >
                  <RotateCcw className="h-3 w-3" /> Resetear
                </button>
              }
            />
            <div className="grid grid-cols-2 gap-1.5">
              {POSE_PRESET_LIST.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  onClick={() =>
                    updateCharacter(character.id, (c) => ({
                      ...c,
                      poseOverrides: { ...preset.bones }
                    }))
                  }
                  className="cursor-pointer rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-2 text-left text-[11px] text-slate-200 transition hover:border-sky-400/60 hover:bg-sky-500/15"
                >
                  <div className="font-semibold text-sky-200">{preset.label}</div>
                  <div className="truncate text-[9.5px] text-slate-400">{preset.description}</div>
                </button>
              ))}
            </div>
          </StudioCard>

          <StudioCard>
            <StudioSectionTitle
              icon={<Bone className="h-3.5 w-3.5" />}
              title="Editor de Hueso Individual"
              accent="indigo"
              right={
                <button
                  type="button"
                  className="studio-btn py-1 text-[10px]"
                  onClick={() =>
                    updateCharacter(character.id, (c) => {
                      const next = { ...(c.poseOverrides ?? {}) };
                      delete next[selectedPoseBone];
                      return { ...c, poseOverrides: next };
                    })
                  }
                >
                  Resetear hueso
                </button>
              }
            />
            <select
              className="studio-input"
              value={selectedPoseBone}
              onChange={(e) => setSelectedPoseBone(e.target.value as VrmBoneName)}
            >
              {POSE_EDITABLE_BONES.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>

            {(() => {
              const current: Vec3 = character.poseOverrides?.[selectedPoseBone] ?? [0, 0, 0];
              const setAxis = (axis: 0 | 1 | 2, val: number) => {
                const updated: Vec3 = [...current];
                updated[axis] = val;
                updateCharacter(character.id, (c) => ({
                  ...c,
                  poseOverrides: {
                    ...(c.poseOverrides ?? {}),
                    [selectedPoseBone]: updated
                  }
                }));
              };
              return (
                <div className="space-y-2 pt-1">
                  <StudioSlider
                    label="Rotación X"
                    value={current[0]}
                    min={-120}
                    max={120}
                    step={1}
                    formatValue={(v) => `${Math.round(v)}°`}
                    onChange={(v) => setAxis(0, v)}
                  />
                  <StudioSlider
                    label="Rotación Y"
                    value={current[1]}
                    min={-120}
                    max={120}
                    step={1}
                    formatValue={(v) => `${Math.round(v)}°`}
                    onChange={(v) => setAxis(1, v)}
                  />
                  <StudioSlider
                    label="Rotación Z"
                    value={current[2]}
                    min={-120}
                    max={120}
                    step={1}
                    formatValue={(v) => `${Math.round(v)}°`}
                    onChange={(v) => setAxis(2, v)}
                  />
                </div>
              );
            })()}
          </StudioCard>

          <StudioCard>
            <StudioSectionTitle
              icon={<Sparkles className="h-3.5 w-3.5" />}
              title="Poses Personalizadas Guardadas"
              accent="fuchsia"
            />
            <div className="flex gap-1.5">
              <input
                className="studio-input flex-1"
                placeholder="Nombre de la pose..."
                value={newPoseName}
                onChange={(e) => setNewPoseName(e.target.value)}
              />
              <button
                type="button"
                className="studio-btn-primary shrink-0"
                onClick={() => {
                  const trimmed = newPoseName.trim();
                  if (!trimmed) return;
                  const presetId = `pose_${Date.now().toString(36)}`;
                  updateCharacter(character.id, (c) => ({
                    ...c,
                    customPoses: [
                      ...(c.customPoses ?? []),
                      { id: presetId, name: trimmed, bones: { ...(c.poseOverrides ?? {}) } }
                    ]
                  }));
                  setNewPoseName("");
                  setStatusMessage(`Pose guardada: ${trimmed}`);
                }}
              >
                Guardar Pose
              </button>
            </div>
            {(character.customPoses ?? []).length === 0 ? (
              <div className="text-[10.5px] text-slate-500">
                Ajusta los huesos y guarda tus poses favoritas para reutilizarlas.
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(character.customPoses ?? []).map((cp) => (
                  <div
                    key={cp.id}
                    className="inline-flex items-center gap-1 rounded-full border border-fuchsia-500/40 bg-fuchsia-500/10 px-2.5 py-0.5 text-[10.5px] text-fuchsia-200"
                  >
                    <button
                      type="button"
                      className="cursor-pointer hover:underline"
                      onClick={() =>
                        updateCharacter(character.id, (c) => ({
                          ...c,
                          poseOverrides: { ...cp.bones }
                        }))
                      }
                    >
                      {cp.name}
                    </button>
                    <button
                      type="button"
                      className="cursor-pointer text-fuchsia-300/70 hover:text-rose-300"
                      title="Eliminar pose"
                      onClick={() =>
                        updateCharacter(character.id, (c) => ({
                          ...c,
                          customPoses: (c.customPoses ?? []).filter((p) => p.id !== cp.id)
                        }))
                      }
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </StudioCard>
        </div>
      )}
    </div>
  );
};
