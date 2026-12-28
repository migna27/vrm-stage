import React, { useRef } from "react";
import { Box, Film, Layers, Trash2, Upload, User, Wand2 } from "lucide-react";
import type { AssetEntry } from "@vrmstage/project-schema";
import { createDefaultBoneAttachment, useProjectStore } from "../store/useProjectStore";
import { PlatformBridge } from "../platform/PlatformBridge";

export const AssetLibraryPanel: React.FC = () => {
  const {
    project,
    selectedCharacterId,
    addAsset,
    removeAsset,
    updateCharacter,
    addAttachment,
    updateActiveScene,
    setActiveTab,
    setStatusMessage
  } = useProjectStore();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const importFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    let count = 0;
    for (const file of Array.from(files)) {
      const entry = PlatformBridge.fileToAssetEntry(file);
      addAsset(entry, file);
      count++;
    }
    setStatusMessage(`Se importaron ${count} recurso(s) a la biblioteca.`);
  };

  const applyAssetQuickAction = (asset: AssetEntry, action: "avatar" | "attach" | "env" | "vrma") => {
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
    } else if (action === "env") {
      updateActiveScene((s) => ({ ...s, environmentAssetId: asset.id }));
      setStatusMessage(`Escenario 3D cargado: ${asset.name}`);
    } else if (action === "vrma" && selectedCharacterId) {
      updateCharacter(selectedCharacterId, (c) => ({ ...c, animation: `vrma:${asset.id}` }));
      setStatusMessage(`Animación VRMA activada: ${asset.name}`);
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
      default:
        return "bg-slate-700 text-slate-200";
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 p-3">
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
          Soporta .vrm (personajes), .glb/.gltf (accesorios y escenarios), .vrma (animaciones), .webm/.mp4 (cinemáticas)
        </div>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".vrm,.glb,.gltf,.vrma,.webm,.mp4,.png,.jpg,.jpeg,.glsl"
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
            Tu biblioteca de recursos está vacía. Arrastra cualquier archivo 3D desde tu computadora (incluso directo al viewport 3D).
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
                  className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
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
                      onClick={() => applyAssetQuickAction(asset, "attach")}
                    >
                      <Box className="h-3 w-3 text-emerald-400" /> Acoplar a Hueso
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
    </div>
  );
};
