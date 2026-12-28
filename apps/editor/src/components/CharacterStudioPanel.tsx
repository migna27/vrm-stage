import React, { useRef, useState } from "react";
import {
  Bone,
  Eye,
  EyeOff,
  Flame,
  Lightbulb,
  Plus,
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
  VRM_BONE_LIST,
  type BoneAttachment,
  type BuiltinAccessoryId,
  type ExpressionPresetName,
  type ParticlePresetId,
  type VrmBoneName
} from "@vrmstage/project-schema";
import { BUILTIN_ACCESSORY_LIST, PROCEDURAL_ANIM_LIST } from "@vrmstage/engine-core";
import {
  createDefaultBoneAttachment,
  useProjectStore
} from "../store/useProjectStore";
import { PlatformBridge } from "../platform/PlatformBridge";
import { ShaderEditorBlock } from "./ShaderEditorBlock";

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
    setStatusMessage
  } = useProjectStore();

  const [subSection, setSubSection] = useState<"attachments" | "avatar" | "expressions">("attachments");
  const [newPropId, setNewPropId] = useState<BuiltinAccessoryId>("wings");
  const [newPresetName, setNewPresetName] = useState("");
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

        {/* Character Studio Sub-navigation */}
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-950/80 p-1">
          <button
            className={`rounded-md py-1 text-[11px] font-medium transition cursor-pointer ${
              subSection === "attachments"
                ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40"
                : "text-slate-400 hover:text-slate-200"
            }`}
            onClick={() => setSubSection("attachments")}
          >
            Huesos ({character.attachments.length})
          </button>
          <button
            className={`rounded-md py-1 text-[11px] font-medium transition cursor-pointer ${
              subSection === "avatar"
                ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40"
                : "text-slate-400 hover:text-slate-200"
            }`}
            onClick={() => setSubSection("avatar")}
          >
            Avatar / Shader
          </button>
          <button
            className={`rounded-md py-1 text-[11px] font-medium transition cursor-pointer ${
              subSection === "expressions"
                ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40"
                : "text-slate-400 hover:text-slate-200"
            }`}
            onClick={() => setSubSection("expressions")}
          >
            Caras / Anim
          </button>
        </div>
      </div>

      {/* SUBSECTION 1: BONE ATTACHMENTS (Priority feature!) */}
      {subSection === "attachments" && (
        <div className="flex-1 space-y-3 overflow-y-auto pr-0.5">
          {/* Quick Add Bar */}
          <div className="space-y-2 rounded-xl border border-sky-500/25 bg-sky-950/15 p-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-300">
              <Bone className="h-3.5 w-3.5" /> Acoplar Recurso a un Hueso VRM
            </div>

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
          </div>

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
                <div className="font-medium text-slate-300">Posición local (X / Y / Z)</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["X", "Y", "Z"] as const).map((axis, idx) => (
                    <label key={axis} className="space-y-0.5">
                      <span className="text-[10px] text-slate-400">
                        {axis}: {selectedAttachment.position[idx].toFixed(2)}
                      </span>
                      <input
                        type="range"
                        min={-1.0}
                        max={1.0}
                        step={0.01}
                        value={selectedAttachment.position[idx]}
                        onChange={(e) =>
                          updateVec3(selectedAttachment, "position", idx as 0 | 1 | 2, Number(e.target.value))
                        }
                        className="w-full accent-sky-400"
                      />
                    </label>
                  ))}
                </div>

                <div className="font-medium text-slate-300">Rotación (°)</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["RX", "RY", "RZ"] as const).map((axis, idx) => (
                    <label key={axis} className="space-y-0.5">
                      <span className="text-[10px] text-slate-400">
                        {axis}: {Math.round(selectedAttachment.rotationDeg[idx])}°
                      </span>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={1}
                        value={selectedAttachment.rotationDeg[idx]}
                        onChange={(e) =>
                          updateVec3(selectedAttachment, "rotationDeg", idx as 0 | 1 | 2, Number(e.target.value))
                        }
                        className="w-full accent-indigo-400"
                      />
                    </label>
                  ))}
                </div>

                <label className="block space-y-0.5">
                  <div className="flex justify-between text-slate-300">
                    <span>Escala uniforme</span>
                    <span>{selectedAttachment.scale[0].toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={3.0}
                    step={0.05}
                    value={selectedAttachment.scale[0]}
                    onChange={(e) => {
                      const s = Number(e.target.value);
                      updateAttachment(character.id, selectedAttachment.id, (p) => ({
                        ...p,
                        scale: [s, s, s]
                      }));
                    }}
                    className="w-full accent-emerald-400"
                  />
                </label>
              </div>

              {/* Spring Secondary Physics for Attachment */}
              {(selectedAttachment.kind === "builtin_prop" || selectedAttachment.kind === "glb_asset") && (
                <>
                  <div className="space-y-2 rounded-lg border border-emerald-500/25 bg-emerald-950/15 p-2.5 text-[11px]">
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
                        <label className="space-y-0.5">
                          <span className="text-slate-400">
                            Rigidez: {selectedAttachment.physics.stiffness}
                          </span>
                          <input
                            type="range"
                            min={2}
                            max={40}
                            step={1}
                            value={selectedAttachment.physics.stiffness}
                            onChange={(e) =>
                              updateAttachment(character.id, selectedAttachment.id, (p) => ({
                                ...p,
                                physics: {
                                  ...(p.physics ?? DEFAULT_SPRING_PHYSICS),
                                  stiffness: Number(e.target.value)
                                }
                              }))
                            }
                            className="w-full accent-emerald-400"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-slate-400">
                            Viento: {selectedAttachment.physics.windScale.toFixed(1)}
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={2.5}
                            step={0.1}
                            value={selectedAttachment.physics.windScale}
                            onChange={(e) =>
                              updateAttachment(character.id, selectedAttachment.id, (p) => ({
                                ...p,
                                physics: {
                                  ...(p.physics ?? DEFAULT_SPRING_PHYSICS),
                                  windScale: Number(e.target.value)
                                }
                              }))
                            }
                            className="w-full accent-emerald-400"
                          />
                        </label>
                      </div>
                    )}
                  </div>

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
                <div className="space-y-2 rounded-lg border border-amber-500/25 bg-amber-950/15 p-2.5 text-[11px]">
                  <div className="font-semibold text-amber-300">Emisor de Partículas en Hueso</div>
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
                    <label className="flex items-center justify-between rounded bg-slate-950/70 px-2 py-1">
                      <span>Color 1</span>
                      <input
                        type="color"
                        value={selectedAttachment.particles.color}
                        onChange={(e) =>
                          updateAttachment(character.id, selectedAttachment.id, (p) => ({
                            ...p,
                            particles: { ...p.particles!, color: e.target.value }
                          }))
                        }
                        className="h-5 w-7 bg-transparent"
                      />
                    </label>
                    <label className="flex items-center justify-between rounded bg-slate-950/70 px-2 py-1">
                      <span>Color 2</span>
                      <input
                        type="color"
                        value={selectedAttachment.particles.secondaryColor}
                        onChange={(e) =>
                          updateAttachment(character.id, selectedAttachment.id, (p) => ({
                            ...p,
                            particles: { ...p.particles!, secondaryColor: e.target.value }
                          }))
                        }
                        className="h-5 w-7 bg-transparent"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label>
                      <span className="text-slate-400">Cantidad: {selectedAttachment.particles.count}</span>
                      <input
                        type="range"
                        min={10}
                        max={160}
                        value={selectedAttachment.particles.count}
                        onChange={(e) =>
                          updateAttachment(character.id, selectedAttachment.id, (p) => ({
                            ...p,
                            particles: { ...p.particles!, count: Number(e.target.value) }
                          }))
                        }
                        className="w-full accent-amber-400"
                      />
                    </label>
                    <label>
                      <span className="text-slate-400">Tamaño: {selectedAttachment.particles.size.toFixed(3)}</span>
                      <input
                        type="range"
                        min={0.02}
                        max={0.2}
                        step={0.005}
                        value={selectedAttachment.particles.size}
                        onChange={(e) =>
                          updateAttachment(character.id, selectedAttachment.id, (p) => ({
                            ...p,
                            particles: { ...p.particles!, size: Number(e.target.value) }
                          }))
                        }
                        className="w-full accent-amber-400"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Bone Light Controls */}
              {selectedAttachment.kind === "light" && selectedAttachment.light && (
                <div className="space-y-2 rounded-lg border border-cyan-500/25 bg-cyan-950/15 p-2.5 text-[11px]">
                  <div className="font-semibold text-cyan-300">Luz Dinámica Acoplada</div>
                  <div className="flex items-center justify-between">
                    <span>Color de Luz</span>
                    <input
                      type="color"
                      value={selectedAttachment.light.color}
                      onChange={(e) =>
                        updateAttachment(character.id, selectedAttachment.id, (p) => ({
                          ...p,
                          light: { ...p.light!, color: e.target.value }
                        }))
                      }
                      className="h-6 w-10 bg-transparent"
                    />
                  </div>
                  <label className="block">
                    <span className="text-slate-400">Intensidad: {selectedAttachment.light.intensity.toFixed(1)}</span>
                    <input
                      type="range"
                      min={0.2}
                      max={8}
                      step={0.1}
                      value={selectedAttachment.light.intensity}
                      onChange={(e) =>
                        updateAttachment(character.id, selectedAttachment.id, (p) => ({
                          ...p,
                          light: { ...p.light!, intensity: Number(e.target.value) }
                        }))
                      }
                      className="w-full accent-cyan-400"
                    />
                  </label>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUBSECTION 2: AVATAR TRANSFORM, SPRINGBONES & CHARACTER SHADER */}
      {subSection === "avatar" && (
        <div className="flex-1 space-y-3 overflow-y-auto pr-0.5">
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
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

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <label>
                <span className="text-slate-400">Pos X: {character.position[0].toFixed(2)}</span>
                <input
                  type="range"
                  min={-5}
                  max={5}
                  step={0.05}
                  value={character.position[0]}
                  onChange={(e) =>
                    updateCharacter(character.id, (c) => ({
                      ...c,
                      position: [Number(e.target.value), c.position[1], c.position[2]]
                    }))
                  }
                  className="w-full accent-sky-400"
                />
              </label>
              <label>
                <span className="text-slate-400">Pos Z: {character.position[2].toFixed(2)}</span>
                <input
                  type="range"
                  min={-5}
                  max={5}
                  step={0.05}
                  value={character.position[2]}
                  onChange={(e) =>
                    updateCharacter(character.id, (c) => ({
                      ...c,
                      position: [c.position[0], c.position[1], Number(e.target.value)]
                    }))
                  }
                  className="w-full accent-sky-400"
                />
              </label>
              <label>
                <span className="text-slate-400">Rotación Y: {Math.round(character.rotationYDeg)}°</span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={character.rotationYDeg}
                  onChange={(e) =>
                    updateCharacter(character.id, (c) => ({
                      ...c,
                      rotationYDeg: Number(e.target.value)
                    }))
                  }
                  className="w-full accent-sky-400"
                />
              </label>
              <label>
                <span className="text-slate-400">Escala: {character.scale.toFixed(2)}x</span>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.05}
                  value={character.scale}
                  onChange={(e) =>
                    updateCharacter(character.id, (c) => ({ ...c, scale: Number(e.target.value) }))
                  }
                  className="w-full accent-sky-400"
                />
              </label>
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
              <label className="block">
                <div className="flex justify-between text-slate-400">
                  <span>Fuerza de viento en SpringBones (pelo/ropa)</span>
                  <span>{character.springBoneWindScale.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={0.1}
                  value={character.springBoneWindScale}
                  onChange={(e) =>
                    updateCharacter(character.id, (c) => ({
                      ...c,
                      springBoneWindScale: Number(e.target.value)
                    }))
                  }
                  className="w-full accent-emerald-400"
                />
              </label>
            </div>
          </div>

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
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
              <Smile className="h-3.5 w-3.5" /> Expresiones VRM
            </div>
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
                  className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition cursor-pointer ${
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
                  <label key={key} className="block">
                    <div className="flex justify-between text-slate-400">
                      <span className="capitalize">{key}</span>
                      <span>{Math.round(val * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={val}
                      onChange={(e) =>
                        updateCharacter(character.id, (c) => ({
                          ...c,
                          expressionWeights: {
                            ...c.expressionWeights,
                            [key]: Number(e.target.value)
                          }
                        }))
                      }
                      className="w-full accent-pink-400"
                    />
                  </label>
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
                      className="rounded-full border border-pink-500/40 bg-pink-500/10 px-2.5 py-0.5 text-[10px] text-pink-200 hover:bg-pink-500/20 cursor-pointer"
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
          </div>

          {/* Animations */}
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
              <Sparkles className="h-3.5 w-3.5" /> Animación Activa
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {PROCEDURAL_ANIM_LIST.map((a) => (
                <button
                  key={a.id}
                  onClick={() => updateCharacter(character.id, (c) => ({ ...c, animation: a.id }))}
                  className={`rounded-md border px-2 py-1.5 text-left text-[11px] transition cursor-pointer ${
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
                    className={`w-full rounded-md border px-2.5 py-1.5 text-left text-[11px] cursor-pointer ${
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
          </div>
        </div>
      )}
    </div>
  );
};
