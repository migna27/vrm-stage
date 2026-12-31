import React, { useRef, useState } from "react";
import { Box, BrainCircuit, Film, FolderOpen, Layers, Music, Sparkles, Trash2, Upload, User, Wand2 } from "lucide-react";
import {
  createDefaultNeuralBehavior,
  FREE_ASSET_CATALOG,
  type AssetEntry
} from "@vrmstage/project-schema";
import { createDefaultBoneAttachment, useProjectStore } from "../store/useProjectStore";
import { PlatformBridge } from "../platform/PlatformBridge";
import { StudioSegmentedControl } from "./ui/StudioPrimitives";
import { FreePresetsCatalog } from "./FreePresetsCatalog";

export const AssetLibraryPanel: React.FC = () => {
  const {
    project,
    selectedCharacterId,
    addAsset,
    removeAsset,
    updateCharacter,
    addAttachment,
    updateActiveScene,
    updateSceneAudio,
    addSceneProp,
    upsertNeuralBehavior,
    setActiveTab,
    setStatusMessage
  } = useProjectStore();

  const [section, setSection] = useState<"presets" | "library">("presets");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const importFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    let count = 0;
    for (const file of Array.from(files)) {
      const entry = PlatformBridge.fileToAssetEntry(file);
      addAsset(entry, file);
      count++;
    }
    setSection("library");
    setStatusMessage(`Se importaron ${count} recurso(s) a la biblioteca.`);
  };

  const applyAssetQuickAction = (
    asset: AssetEntry,
    action: "avatar" | "attach" | "env" | "prop" | "vrma" | "onnx" | "audio"
  ) => {
    if (action === "avatar" && selectedCharacterId) {
      updateCharacter(selectedCharacterId, (c) => ({ ...c, assetId: asset.id }));
      setActiveTab("character");
      setStatusMessage(`Avatar cambiado a ${asset.name}`);
    } else if (action === "attach" && selectedCharacterId) {
      const att = createDefaultBoneAttachment({
        name: asset.name.replace(/\.(glb|gltf)$/i, ""),
        bone: "head",
        kind: "glb_asset",
        assetId: asset.id,
        position: [0, 0.2, 0]
      });
      addAttachment(selectedCharacterId, att);
      setActiveTab("character");
      setStatusMessage(`Modelo '${asset.name}' acoplado al hueso head.`);
    } else if (action === "prop") {
      addSceneProp({
        name: asset.name.replace(/\.(glb|gltf)$/i, ""),
        kind: "glb_asset",
        assetId: asset.id,
        solid: true
      });
      setActiveTab("lighting");
    } else if (action === "env") {
      updateActiveScene((s) => ({ ...s, environmentAssetId: asset.id }));
      setStatusMessage(`Escenario 3D cargado: ${asset.name}`);
    } else if (action === "vrma" && selectedCharacterId) {
      updateCharacter(selectedCharacterId, (c) => ({ ...c, animation: `vrma:${asset.id}` }));
      setStatusMessage(`Animación VRMA activada: ${asset.name}`);
    } else if (action === "audio") {
      updateSceneAudio({ bgmAssetId: asset.id });
      setActiveTab("lighting");
      setStatusMessage(`Música BGM asignada: ${asset.name}`);
    } else if (action === "onnx" && selectedCharacterId) {
      const existing = (project.neuralBehaviors ?? []).find(
        (n) => n.characterId === selectedCharacterId
      );
      const base = existing ?? createDefaultNeuralBehavior(selectedCharacterId, "curious_companion");
      upsertNeuralBehavior({
        ...base,
        enabled: true,
        backend: "onnx_asset",
        onnxAssetId: asset.id,
        name: `ONNX: ${asset.name.replace(/\.onnx$/i, "")}`
      });
      setActiveTab("gameplay");
      setStatusMessage(`Modelo ONNX asignado al personaje: ${asset.name}`);
    }
  };

  const kindBadge = (kind: AssetEntry["kind"]) => {
    switch (kind) {
      case "vrm":
        return "bg-sky-500/20 text-sky-300";
      case "glb":
        return "bg-emerald-500/20 text-emerald-300";
      case "vrma":
        return "bg-purple-500/20 text-purple-300";
      case "video":
        return "bg-amber-500/20 text-amber-300";
      case "onnx":
        return "bg-fuchsia-500/20 text-fuchsia-300";
      case "audio":
        return "bg-cyan-500/20 text-cyan-300";
      default:
        return "bg-slate-700 text-slate-200";
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <StudioSegmentedControl
        value={section}
        onChange={setSection}
        options={[
          {
            id: "presets",
            label: `Presets Libres (${FREE_ASSET_CATALOG.length})`,
            icon: <Sparkles className="h-3.5 w-3.5" />
          },
          {
            id: "library",
            label: `Mi Biblioteca (${project.assets.length})`,
            icon: <FolderOpen className="h-3.5 w-3.5" />
          }
        ]}
      />

      {section === "presets" ? (
        <FreePresetsCatalog />
      ) : (
        <>
          {/* Drag & Drop Zone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              importFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-sky-500/40 bg-sky-950/20 p-5 text-center transition hover:border-sky-400 hover:bg-sky-950/35"
          >
            <Upload className="h-6 w-6 text-sky-400" />
            <div className="text-xs font-semibold text-slate-100">
              Arrastra archivos aquí o haz clic para importar
            </div>
            <div className="text-[10px] text-slate-400">
              Soporta .vrm, .glb/.gltf, .vrma, .mp3/.wav/.ogg, .webm/.mp4 y .onnx
            </div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".vrm,.glb,.gltf,.vrma,.webm,.mp4,.png,.jpg,.jpeg,.glsl,.onnx,.mp3,.wav,.ogg,.m4a"
              className="hidden"
              onChange={(e) => {
                importFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

          {/* Asset List */}
          <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
            {project.assets.length === 0 ? (
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 text-center text-[11px] text-slate-400">
                Tu biblioteca de recursos está vacía. Arrastra cualquier archivo 3D, audio o modelo .onnx desde tu computadora, o importa modelos reales desde &quot;Presets Libres&quot;.
              </div>
            ) : (
              project.assets.map((asset) => (
                <div
                  key={asset.id}
                  className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/70 p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-slate-100">{asset.name}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px]">
                        <span className={`rounded px-1.5 py-0.5 font-semibold uppercase ${kindBadge(asset.kind)}`}>
                          {asset.kind}
                        </span>
                        {asset.sizeBytes !== undefined && (
                          <span className="text-slate-500">
                            {(asset.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                      onClick={() => removeAsset(asset.id)}
                      title="Quitar de biblioteca"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {asset.kind === "vrm" && (
                      <button
                        className="studio-btn text-[11px]"
                        onClick={() => applyAssetQuickAction(asset, "avatar")}
                      >
                        <User className="h-3 w-3 text-sky-400" /> Usar como Personaje
                      </button>
                    )}
                    {asset.kind === "glb" && (
                      <>
                        <button
                          className="studio-btn text-[11px]"
                          onClick={() => applyAssetQuickAction(asset, "prop")}
                        >
                          <Box className="h-3 w-3 text-violet-400" /> Colocar como Objeto 3D
                        </button>
                        <button
                          className="studio-btn text-[11px]"
                          onClick={() => applyAssetQuickAction(asset, "attach")}
                        >
                          <Sparkles className="h-3 w-3 text-emerald-400" /> Acoplar a Hueso
                        </button>
                        <button
                          className="studio-btn text-[11px]"
                          onClick={() => applyAssetQuickAction(asset, "env")}
                        >
                          <Layers className="h-3 w-3 text-indigo-400" /> Usar como Escenario
                        </button>
                      </>
                    )}
                    {asset.kind === "vrma" && (
                      <button
                        className="studio-btn text-[11px]"
                        onClick={() => applyAssetQuickAction(asset, "vrma")}
                      >
                        <Wand2 className="h-3 w-3 text-purple-400" /> Reproducir Animación
                      </button>
                    )}
                    {asset.kind === "audio" && (
                      <button
                        className="studio-btn text-[11px]"
                        onClick={() => applyAssetQuickAction(asset, "audio")}
                      >
                        <Music className="h-3 w-3 text-cyan-400" /> Usar como Música (BGM)
                      </button>
                    )}
                    {asset.kind === "onnx" && (
                      <button
                        className="studio-btn text-[11px]"
                        onClick={() => applyAssetQuickAction(asset, "onnx")}
                      >
                        <BrainCircuit className="h-3 w-3 text-fuchsia-400" /> Usar en IA Neuronal
                      </button>
                    )}
                    {asset.kind === "video" && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-amber-300">
                        <Film className="h-3 w-3" /> Disponible para pasos de Video en Cinemáticas
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
};
