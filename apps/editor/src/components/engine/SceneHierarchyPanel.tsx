import React, { useState } from "react";
import {
  Box,
  Camera,
  ChevronDown,
  ChevronRight,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  Film,
  Layers,
  Lightbulb,
  MapPin,
  Package,
  Plus,
  Search,
  Sparkles,
  Sun,
  Trash2,
  User,
  UserPlus,
  X
} from "lucide-react";
import { useProjectStore } from "../../store/useProjectStore";
import { useEngine } from "../../context/EngineContext";

export interface SceneHierarchyPanelProps {
  tutorialActive: boolean;
  onCollapse: () => void;
}

export const SceneHierarchyPanel: React.FC<SceneHierarchyPanelProps> = ({
  tutorialActive,
  onCollapse
}) => {
  const {
    project,
    selectedCharacterId,
    selectedAttachmentId,
    selectedLightId,
    selectedColliderId,
    selectedTriggerId,
    selectedPropId,
    gizmoTargetKind,
    setActiveScene,
    addScene,
    duplicateActiveScene,
    removeScene,
    setSelectedCharacterId,
    setSelectedAttachmentId,
    setSelectedLightId,
    setSelectedColliderId,
    setSelectedTriggerId,
    setSelectedPropId,
    setGizmoTargetKind,
    setActiveTab,
    addCharacter,
    duplicateCharacter,
    removeCharacter,
    duplicateAttachment,
    updateAttachment,
    removeAttachment,
    updateLighting,
    addSceneTrigger,
    updateSceneTrigger,
    duplicateSceneTrigger,
    removeSceneTrigger,
    addSceneProp,
    updateSceneProp,
    duplicateSceneProp,
    removeSceneProp,
    addCameraBookmark,
    updateCameraBookmark,
    removeCameraBookmark,
    setStatusMessage
  } = useProjectStore();
  const { syncResetCamera, focusSelected, captureCameraShot, applyCameraShot } = useEngine();

  const [filter, setFilter] = useState("");
  const [scenesOpen, setScenesOpen] = useState(true);
  const [actorsOpen, setActorsOpen] = useState(true);
  const [propsOpen, setPropsOpen] = useState(true);
  const [camerasOpen, setCamerasOpen] = useState(true);
  const [lightsOpen, setLightsOpen] = useState(true);
  const [collidersOpen, setCollidersOpen] = useState(false);
  const [triggersOpen, setTriggersOpen] = useState(true);

  const activeScene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  const q = filter.trim().toLowerCase();

  if (!activeScene) return null;

  const filteredChars = activeScene.characters.filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.attachments.some((a) => a.name.toLowerCase().includes(q) || a.bone.toLowerCase().includes(q))
  );
  const filteredProps = (activeScene.props ?? []).filter(
    (p) =>
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.builtinProp ?? "").toLowerCase().includes(q)
  );
  const filteredLights = (activeScene.lighting.dynamicLights ?? []).filter(
    (l) => !q || l.name.toLowerCase().includes(q)
  );
  const filteredColliders = (activeScene.physics.colliders ?? []).filter(
    (col) => !q || col.name.toLowerCase().includes(q) || col.shape.toLowerCase().includes(q)
  );
  const filteredTriggers = (activeScene.triggers ?? []).filter(
    (tr) =>
      !q ||
      tr.name.toLowerCase().includes(q) ||
      (tr.promptLabel ?? "").toLowerCase().includes(q)
  );
  const filteredBookmarks = (activeScene.cameraBookmarks ?? []).filter(
    (b) => !q || b.name.toLowerCase().includes(q)
  );

  return (
    <aside
      data-tutorial-anchor="hierarchy"
      className={`flex h-full min-w-0 flex-col border-r border-[#242b38] bg-[#10141c] text-[11px] ${
        tutorialActive ? "tutorial-anchor-active" : ""
      }`}
    >
      {/* Header */}
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#222936] bg-[#141923] px-2.5">
        <div className="flex items-center gap-1.5 font-semibold tracking-wide text-slate-200 uppercase text-[10px]">
          <Layers className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
          <span>Jerarquía</span>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title="Añadir personaje VRM"
            aria-label="Añadir personaje VRM"
            onClick={() => {
              addCharacter();
              setStatusMessage("Nuevo personaje añadido a la escena.");
            }}
            className="engine-tool-btn p-1"
          >
            <UserPlus className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          </button>
          <button
            type="button"
            title="Nueva escena"
            aria-label="Nueva escena"
            onClick={() => addScene()}
            className="engine-tool-btn p-1"
          >
            <Plus className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
          </button>
          <button
            type="button"
            title="Ocultar Jerarquía"
            aria-label="Ocultar Jerarquía"
            onClick={onCollapse}
            className="engine-tool-btn p-1 text-slate-400"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Filter input */}
      <div className="shrink-0 border-b border-[#1f2532] p-1.5">
        <div className="flex items-center gap-1.5 rounded border border-[#262e3e] bg-[#0b0e14] px-2 py-1 focus-within:border-sky-500/70">
          <Search className="h-3 w-3 shrink-0 text-slate-500" aria-hidden="true" />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filtrar objetos..."
            aria-label="Filtrar objetos en la jerarquía"
            className="w-full bg-transparent text-[11px] text-slate-200 placeholder-slate-500 outline-none"
          />
          {filter && (
            <button
              type="button"
              onClick={() => setFilter("")}
              className="cursor-pointer text-slate-500 hover:text-slate-200"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* Tree Content */}
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-1.5">
        {/* Escenas */}
        <div>
          <div className="flex items-center justify-between px-1 py-0.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
            <button
              type="button"
              onClick={() => setScenesOpen((v) => !v)}
              className="flex cursor-pointer items-center gap-1 hover:text-slate-200"
            >
              {scenesOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              <span>Escenas ({project.scenes.length})</span>
            </button>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                title="Duplicar escena activa"
                onClick={duplicateActiveScene}
                className="cursor-pointer rounded p-0.5 text-slate-500 hover:bg-slate-800 hover:text-sky-300"
              >
                <Copy className="h-2.5 w-2.5" />
              </button>
              <button
                type="button"
                disabled={project.scenes.length <= 1}
                title="Eliminar escena activa"
                onClick={() => removeScene(project.activeSceneId)}
                className="cursor-pointer rounded p-0.5 text-slate-500 hover:bg-slate-800 hover:text-rose-300 disabled:opacity-30"
              >
                <Trash2 className="h-2.5 w-2.5" />
              </button>
            </div>
          </div>

          {scenesOpen && (
            <div className="mt-0.5 space-y-0.5 pl-1">
              {project.scenes.map((sc) => {
                const isActive = sc.id === project.activeSceneId;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setActiveScene(sc.id);
                      syncResetCamera({ ...project, activeSceneId: sc.id });
                    }}
                    className={`flex w-full cursor-pointer items-center gap-1.5 rounded px-2 py-1 text-left transition ${
                      isActive
                        ? "bg-sky-500/18 text-sky-200 ring-1 ring-sky-400/35"
                        : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-200"
                    }`}
                  >
                    <Film className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate font-medium">{sc.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Entorno base node */}
        <button
          type="button"
          onClick={() => setActiveTab("lighting")}
          className="flex w-full cursor-pointer items-center gap-1.5 rounded border border-transparent px-2 py-1 text-left text-slate-300 hover:border-[#2a3344] hover:bg-slate-800/60"
        >
          <Sun className="h-3 w-3 shrink-0 text-amber-400" aria-hidden="true" />
          <span className="truncate">Escenario: {activeScene.stagePreset ?? "cyber_plaza"}</span>
        </button>

        {/* Personajes y Accesorios */}
        <div>
          <button
            type="button"
            onClick={() => setActorsOpen((v) => !v)}
            className="flex w-full cursor-pointer items-center gap-1 px-1 py-0.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase hover:text-slate-200"
          >
            {actorsOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            <span>Personajes ({filteredChars.length})</span>
          </button>

          {actorsOpen && (
            <div className="mt-0.5 space-y-0.5 pl-1">
              {activeScene.characters.length === 0 ? (
                <div className="rounded border border-dashed border-[#2b3140] bg-[#0d1016] px-2.5 py-2 text-[10.5px] text-slate-400">
                  <p className="mb-1.5">Escena vacía. Añade un personaje para empezar.</p>
                  <button
                    type="button"
                    onClick={() => {
                      addCharacter();
                      setActiveTab("character");
                      setStatusMessage("Nuevo personaje añadido a la escena.");
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded bg-amber-400/18 px-2 py-1 text-[10px] font-semibold text-amber-200 ring-1 ring-amber-400/40 hover:bg-amber-400/30"
                  >
                    <UserPlus className="h-3 w-3" aria-hidden="true" />
                    Añadir personaje
                  </button>
                </div>
              ) : null}
              {filteredChars.map((char) => {
                const isSelected =
                  selectedCharacterId === char.id && gizmoTargetKind === "character";
                const isParentSelected = selectedCharacterId === char.id;
                return (
                  <div key={char.id} className="space-y-0.5">
                    <div
                      className={`group flex items-center justify-between gap-1 rounded px-1.5 py-1 transition ${
                        isSelected
                          ? "bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/40"
                          : isParentSelected
                            ? "bg-slate-800/60 text-slate-200"
                            : "text-slate-300 hover:bg-slate-800/50"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCharacterId(char.id);
                          setGizmoTargetKind("character");
                          setActiveTab("character");
                        }}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
                      >
                        <User className="h-3 w-3 shrink-0 text-sky-400" aria-hidden="true" />
                        <span className="truncate font-medium">{char.name}</span>
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                        <button
                          type="button"
                          title="Enfocar (F)"
                          onClick={() => {
                            setSelectedCharacterId(char.id);
                            setGizmoTargetKind("character");
                            setTimeout(focusSelected, 10);
                          }}
                          className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-sky-200"
                        >
                          <Crosshair className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          title="Duplicar personaje (Ctrl+D)"
                          onClick={() => duplicateCharacter(char.id)}
                          className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-emerald-200"
                        >
                          <Copy className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          disabled={activeScene.characters.length <= 1}
                          title="Eliminar personaje"
                          onClick={() => removeCharacter(char.id)}
                          className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-rose-300 disabled:opacity-30"
                        >
                          <Trash2 className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    </div>

                    {/* Nested Attachments */}
                    {char.attachments.length > 0 && (
                      <div className="ml-3 space-y-0.5 border-l border-[#232b3a] pl-2">
                        {char.attachments
                          .filter(
                            (a) =>
                              !q ||
                              a.name.toLowerCase().includes(q) ||
                              a.bone.toLowerCase().includes(q) ||
                              char.name.toLowerCase().includes(q)
                          )
                          .map((att) => {
                            const attSelected =
                              selectedCharacterId === char.id &&
                              selectedAttachmentId === att.id &&
                              gizmoTargetKind === "attachment";
                            return (
                              <div
                                key={att.id}
                                className={`group flex items-center justify-between gap-1 rounded px-1.5 py-0.5 text-[10.5px] transition ${
                                  attSelected
                                    ? "bg-amber-500/18 text-amber-100 ring-1 ring-amber-400/40"
                                    : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-200"
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedCharacterId(char.id);
                                    setSelectedAttachmentId(att.id);
                                    setGizmoTargetKind("attachment");
                                    setActiveTab("character");
                                  }}
                                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
                                >
                                  <Sparkles className="h-2.5 w-2.5 shrink-0 text-amber-400" aria-hidden="true" />
                                  <span className={`truncate ${!att.visible ? "line-through opacity-50" : ""}`}>
                                    {att.name}
                                  </span>
                                  <span className="shrink-0 font-mono text-[9px] text-slate-500">
                                    {att.bone}
                                  </span>
                                </button>
                                <div className="flex shrink-0 items-center gap-0.5">
                                  <button
                                    type="button"
                                    title={att.visible ? "Ocultar accesorio" : "Mostrar accesorio"}
                                    onClick={() =>
                                      updateAttachment(char.id, att.id, (prev) => ({
                                        ...prev,
                                        visible: !prev.visible
                                      }))
                                    }
                                    className="cursor-pointer rounded p-0.5 text-slate-500 hover:text-slate-100"
                                  >
                                    {att.visible ? (
                                      <Eye className="h-2.5 w-2.5" />
                                    ) : (
                                      <EyeOff className="h-2.5 w-2.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    title="Duplicar accesorio"
                                    onClick={() => duplicateAttachment(char.id, att.id)}
                                    className="hidden cursor-pointer rounded p-0.5 text-slate-500 hover:text-emerald-300 group-hover:inline-flex"
                                  >
                                    <Copy className="h-2.5 w-2.5" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Eliminar accesorio"
                                    onClick={() => removeAttachment(char.id, att.id)}
                                    className="hidden cursor-pointer rounded p-0.5 text-slate-500 hover:text-rose-300 group-hover:inline-flex"
                                  >
                                    <Trash2 className="h-2.5 w-2.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Objetos / Props 3D */}
        <div>
          <div className="flex items-center justify-between px-1 py-0.5">
            <button
              type="button"
              onClick={() => setPropsOpen((v) => !v)}
              className="flex flex-1 cursor-pointer items-center gap-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase hover:text-slate-200"
            >
              {propsOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              <span>Objetos 3D ({filteredProps.length})</span>
            </button>
            <button
              type="button"
              title="Añadir Objeto / Prop 3D (Cofre)"
              aria-label="Añadir Objeto 3D"
              onClick={() => {
                addSceneProp({ builtinProp: "chest" });
                setPropsOpen(true);
                setActiveTab("lighting");
              }}
              className="cursor-pointer rounded p-0.5 text-violet-400 hover:bg-slate-800 hover:text-violet-200"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          {propsOpen && (
            <div className="mt-0.5 space-y-0.5 pl-1">
              {filteredProps.length === 0 ? (
                <div className="px-2 py-1 text-[10px] text-slate-500">Sin objetos 3D</div>
              ) : (
                filteredProps.map((prop) => {
                  const isPropSelected =
                    gizmoTargetKind === "prop" && selectedPropId === prop.id;
                  return (
                    <div
                      key={prop.id}
                      className={`group flex items-center justify-between gap-1 rounded px-2 py-0.5 transition ${
                        isPropSelected
                          ? "bg-violet-500/20 text-violet-100 ring-1 ring-violet-400/45"
                          : "text-slate-300 hover:bg-slate-800/50"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPropId(prop.id);
                          setGizmoTargetKind("prop");
                          setActiveTab("lighting");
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
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          title="Enfocar objeto (F)"
                          onClick={() => {
                            setSelectedPropId(prop.id);
                            setGizmoTargetKind("prop");
                            setTimeout(focusSelected, 10);
                          }}
                          className="hidden cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-violet-200 group-hover:inline-flex"
                        >
                          <Crosshair className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          title={prop.visible ? "Ocultar objeto" : "Mostrar objeto"}
                          onClick={() =>
                            updateSceneProp(prop.id, (prev) => ({
                              ...prev,
                              visible: !prev.visible
                            }))
                          }
                          className="cursor-pointer rounded p-0.5 text-slate-500 hover:text-slate-100"
                        >
                          {prop.visible ? <Eye className="h-2.5 w-2.5" /> : <EyeOff className="h-2.5 w-2.5" />}
                        </button>
                        <button
                          type="button"
                          title="Duplicar objeto (Ctrl+D)"
                          onClick={() => duplicateSceneProp(prop.id)}
                          className="hidden cursor-pointer rounded p-0.5 text-slate-500 hover:text-emerald-300 group-hover:inline-flex"
                        >
                          <Copy className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          title="Eliminar objeto"
                          onClick={() => removeSceneProp(prop.id)}
                          className="hidden cursor-pointer rounded p-0.5 text-slate-500 hover:text-rose-300 group-hover:inline-flex"
                        >
                          <Trash2 className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Marcadores de Cámara */}
        <div>
          <div className="flex items-center justify-between px-1 py-0.5">
            <button
              type="button"
              onClick={() => setCamerasOpen((v) => !v)}
              className="flex flex-1 cursor-pointer items-center gap-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase hover:text-slate-200"
            >
              {camerasOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              <span>Cámaras ({filteredBookmarks.length})</span>
            </button>
            <button
              type="button"
              title="Guardar vista de cámara actual"
              aria-label="Guardar vista de cámara actual"
              onClick={() => {
                const shot = captureCameraShot();
                if (!shot) return;
                const nextIndex = (activeScene.cameraBookmarks?.length ?? 0) + 1;
                addCameraBookmark(`Cámara ${nextIndex}`, shot);
                setCamerasOpen(true);
                setStatusMessage(`Marcador "Cámara ${nextIndex}" guardado.`);
              }}
              className="cursor-pointer rounded p-0.5 text-sky-400 hover:bg-slate-800 hover:text-sky-200"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          {camerasOpen && (
            <div className="mt-0.5 space-y-0.5 pl-1">
              {filteredBookmarks.length === 0 ? (
                <div className="px-2 py-1 text-[10px] text-slate-500">Sin marcadores de cámara</div>
              ) : (
                filteredBookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="group flex items-center justify-between gap-1 rounded px-2 py-0.5 text-slate-300 transition hover:bg-slate-800/50"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        applyCameraShot(bm.shot, 0.55);
                        setStatusMessage(`Cámara: ${bm.name}`);
                      }}
                      title={`Ir a vista "${bm.name}"`}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
                    >
                      <Camera className="h-3 w-3 shrink-0 text-sky-400" aria-hidden="true" />
                      <span className="truncate">{bm.name}</span>
                      <span className="ml-auto font-mono text-[8.5px] text-slate-500">
                        {bm.shot.preset === "custom" ? "vista" : bm.shot.preset}
                      </span>
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                      <button
                        type="button"
                        title="Actualizar con la vista actual"
                        onClick={() => {
                          const shot = captureCameraShot();
                          if (!shot) return;
                          updateCameraBookmark(bm.id, (prev) => ({ ...prev, shot }));
                          setStatusMessage(`Marcador "${bm.name}" actualizado.`);
                        }}
                        className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-sky-200"
                      >
                        <Crosshair className="h-2.5 w-2.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        title="Eliminar marcador"
                        onClick={() => removeCameraBookmark(bm.id)}
                        className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-rose-300"
                      >
                        <Trash2 className="h-2.5 w-2.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Luces Dinámicas */}
        <div>
          <button
            type="button"
            onClick={() => setLightsOpen((v) => !v)}
            className="flex w-full cursor-pointer items-center gap-1 px-1 py-0.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase hover:text-slate-200"
          >
            {lightsOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            <span>Luces ({filteredLights.length})</span>
          </button>

          {lightsOpen && (
            <div className="mt-0.5 space-y-0.5 pl-1">
              {filteredLights.length === 0 ? (
                <div className="px-2 py-1 text-[10px] text-slate-500">Sin luces dinámicas</div>
              ) : (
                filteredLights.map((light) => {
                  const isLightSelected =
                    gizmoTargetKind === "light" && selectedLightId === light.id;
                  return (
                    <div
                      key={light.id}
                      className={`group flex items-center justify-between gap-1 rounded px-2 py-0.5 transition ${
                        isLightSelected
                          ? "bg-amber-400/20 text-amber-100 ring-1 ring-amber-400/45"
                          : "text-slate-300 hover:bg-slate-800/50"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLightId(light.id);
                          setGizmoTargetKind("light");
                          setActiveTab("lighting");
                        }}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
                      >
                        <Lightbulb
                          className="h-3 w-3 shrink-0"
                          style={{ color: light.enabled ? light.color : "#475569" }}
                        />
                        <span className={`truncate ${!light.enabled ? "opacity-50" : ""}`}>
                          {light.name}
                        </span>
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          title="Enfocar luz (F)"
                          onClick={() => {
                            setSelectedLightId(light.id);
                            setGizmoTargetKind("light");
                            setTimeout(focusSelected, 10);
                          }}
                          className="hidden cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-amber-200 group-hover:inline-flex"
                        >
                          <Crosshair className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          title={light.enabled ? "Apagar luz" : "Encender luz"}
                          onClick={() =>
                            updateLighting({
                              dynamicLights: activeScene.lighting.dynamicLights.map((l) =>
                                l.id === light.id ? { ...l, enabled: !l.enabled } : l
                              )
                            })
                          }
                          className="cursor-pointer rounded p-0.5 text-slate-500 hover:text-slate-100"
                        >
                          {light.enabled ? <Eye className="h-2.5 w-2.5" /> : <EyeOff className="h-2.5 w-2.5" />}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Colisionadores */}
        <div>
          <button
            type="button"
            onClick={() => setCollidersOpen((v) => !v)}
            className="flex w-full cursor-pointer items-center gap-1 px-1 py-0.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase hover:text-slate-200"
          >
            {collidersOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            <span>Colisionadores ({filteredColliders.length})</span>
          </button>

          {collidersOpen && (
            <div className="mt-0.5 space-y-0.5 pl-1">
              {filteredColliders.length === 0 ? (
                <div className="px-2 py-1 text-[10px] text-slate-500">Sin colisionadores</div>
              ) : (
                filteredColliders.map((col) => {
                  const isColSelected =
                    gizmoTargetKind === "collider" && selectedColliderId === col.id;
                  return (
                    <div
                      key={col.id}
                      className={`group flex items-center justify-between gap-1 rounded px-2 py-0.5 transition ${
                        isColSelected
                          ? "bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/45"
                          : "text-slate-300 hover:bg-slate-800/50"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedColliderId(col.id);
                          setGizmoTargetKind("collider");
                          setActiveTab("lighting");
                        }}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
                      >
                        <Box className="h-3 w-3 shrink-0 text-cyan-400" aria-hidden="true" />
                        <span className="truncate">{col.name}</span>
                        <span className="ml-auto font-mono text-[9px] text-slate-500">
                          {col.shape}
                        </span>
                      </button>
                      <button
                        type="button"
                        title="Enfocar colisionador (F)"
                        onClick={() => {
                          setSelectedColliderId(col.id);
                          setGizmoTargetKind("collider");
                          setTimeout(focusSelected, 10);
                        }}
                        className="hidden cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-cyan-200 group-hover:inline-flex"
                      >
                        <Crosshair className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Triggers / Zonas 3D */}
        <div>
          <div className="flex items-center justify-between px-1 py-0.5">
            <button
              type="button"
              onClick={() => setTriggersOpen((v) => !v)}
              className="flex flex-1 cursor-pointer items-center gap-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase hover:text-slate-200"
            >
              {triggersOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              <span>Triggers ({filteredTriggers.length})</span>
            </button>
            <button
              type="button"
              title="Añadir Trigger / Zona 3D"
              aria-label="Añadir Trigger 3D"
              onClick={() => {
                addSceneTrigger();
                setTriggersOpen(true);
                setActiveTab("gameplay");
              }}
              className="cursor-pointer rounded p-0.5 text-emerald-400 hover:bg-slate-800 hover:text-emerald-200"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          {triggersOpen && (
            <div className="mt-0.5 space-y-0.5 pl-1">
              {filteredTriggers.length === 0 ? (
                <div className="px-2 py-1 text-[10px] text-slate-500">Sin zonas trigger</div>
              ) : (
                filteredTriggers.map((tr) => {
                  const isTrSelected =
                    gizmoTargetKind === "trigger" && selectedTriggerId === tr.id;
                  return (
                    <div
                      key={tr.id}
                      className={`group flex items-center justify-between gap-1 rounded px-2 py-0.5 transition ${
                        isTrSelected
                          ? "bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-400/45"
                          : "text-slate-300 hover:bg-slate-800/50"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTriggerId(tr.id);
                          setGizmoTargetKind("trigger");
                          setActiveTab("gameplay");
                        }}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
                      >
                        <MapPin
                          className="h-3 w-3 shrink-0"
                          style={{ color: tr.enabled ? tr.color || "#10b981" : "#475569" }}
                        />
                        <span className={`truncate ${!tr.enabled ? "opacity-50" : ""}`}>
                          {tr.name}
                        </span>
                        <span className="ml-auto font-mono text-[8.5px] text-slate-500">
                          {tr.kind === "interact" ? "E" : "⇄"}
                        </span>
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          title="Enfocar trigger (F)"
                          onClick={() => {
                            setSelectedTriggerId(tr.id);
                            setGizmoTargetKind("trigger");
                            setTimeout(focusSelected, 10);
                          }}
                          className="hidden cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-emerald-200 group-hover:inline-flex"
                        >
                          <Crosshair className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          title={tr.enabled ? "Desactivar trigger" : "Activar trigger"}
                          onClick={() =>
                            updateSceneTrigger(tr.id, (prev) => ({
                              ...prev,
                              enabled: !prev.enabled
                            }))
                          }
                          className="cursor-pointer rounded p-0.5 text-slate-500 hover:text-slate-100"
                        >
                          {tr.enabled ? <Eye className="h-2.5 w-2.5" /> : <EyeOff className="h-2.5 w-2.5" />}
                        </button>
                        <button
                          type="button"
                          title="Duplicar trigger"
                          onClick={() => duplicateSceneTrigger(tr.id)}
                          className="hidden cursor-pointer rounded p-0.5 text-slate-500 hover:text-emerald-300 group-hover:inline-flex"
                        >
                          <Copy className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          title="Eliminar trigger"
                          onClick={() => removeSceneTrigger(tr.id)}
                          className="hidden cursor-pointer rounded p-0.5 text-slate-500 hover:text-rose-300 group-hover:inline-flex"
                        >
                          <Trash2 className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
