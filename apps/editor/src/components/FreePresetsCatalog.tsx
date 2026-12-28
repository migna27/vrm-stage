import React, { useMemo, useState } from "react";
import {
  Box,
  Download,
  ExternalLink,
  Layers,
  Plus,
  Search,
  User,
  Wand2
} from "lucide-react";
import {
  FREE_ASSET_CATALOG,
  freePresetToAssetEntry,
  type FreeAssetPreset,
  type FreeAssetRole
} from "@vrmstage/project-schema";
import { createDefaultBoneAttachment, useProjectStore } from "../store/useProjectStore";
import { StudioBadge, StudioCard, StudioSegmentedControl } from "./ui/StudioPrimitives";

type FilterValue = "all" | FreeAssetRole;

function getLicenseTone(license: string): "emerald" | "sky" | "indigo" | "amber" {
  if (license.startsWith("CC0")) return "emerald";
  if (license === "MIT") return "sky";
  if (license.includes("VRM")) return "indigo";
  return "amber";
}

function getRoleIcon(role: FreeAssetRole): React.ReactNode {
  switch (role) {
    case "avatar":
      return <User className="h-3.5 w-3.5 text-sky-400" />;
    case "animation":
      return <Wand2 className="h-3.5 w-3.5 text-purple-400" />;
    case "accessory":
      return <Box className="h-3.5 w-3.5 text-emerald-400" />;
    case "environment":
      return <Layers className="h-3.5 w-3.5 text-indigo-400" />;
  }
}

export const FreePresetsCatalog: React.FC = () => {
  const {
    project,
    selectedCharacterId,
    addAsset,
    updateCharacter,
    addAttachment,
    updateActiveScene,
    setStatusMessage
  } = useProjectStore();

  const [roleFilter, setRoleFilter] = useState<FilterValue>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FREE_ASSET_CATALOG.filter((preset) => {
      if (roleFilter !== "all" && preset.role !== roleFilter) return false;
      if (!q) return true;
      return (
        preset.name.toLowerCase().includes(q) ||
        preset.description.toLowerCase().includes(q) ||
        preset.license.toLowerCase().includes(q) ||
        preset.author.toLowerCase().includes(q) ||
        preset.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [query, roleFilter]);

  const activeScene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  const targetCharId = selectedCharacterId || activeScene?.characters[0]?.id || "";

  const ensureAdded = (preset: FreeAssetPreset) => {
    const entry = freePresetToAssetEntry(preset);
    addAsset(entry);
    return entry;
  };

  const handleAddOnly = (preset: FreeAssetPreset) => {
    ensureAdded(preset);
    setStatusMessage(`Preset añadido a Mi Biblioteca: ${preset.name}`);
  };

  const handleApplyPreset = (preset: FreeAssetPreset) => {
    const entry = ensureAdded(preset);
    if (preset.role === "avatar" && targetCharId) {
      updateCharacter(targetCharId, (c) => ({ ...c, assetId: entry.id }));
      setStatusMessage(`Avatar aplicado (${preset.license}): ${preset.name}`);
    } else if (preset.role === "animation" && targetCharId) {
      updateCharacter(targetCharId, (c) => ({ ...c, animation: `vrma:${entry.id}` }));
      setStatusMessage(`Animación VRMA aplicada: ${preset.name}`);
    } else if (preset.role === "accessory" && targetCharId) {
      const att = createDefaultBoneAttachment({
        name: preset.name,
        bone: preset.defaultBone ?? "head",
        kind: "glb_asset",
        assetId: entry.id,
        position: preset.defaultPosition ? [...preset.defaultPosition] : [0, 0.1, 0],
        scale: preset.defaultScale ? [...preset.defaultScale] : [1, 1, 1]
      });
      addAttachment(targetCharId, att);
      setStatusMessage(`Accesorio '${preset.name}' acoplado al hueso ${att.bone}.`);
    } else if (preset.role === "environment") {
      updateActiveScene((s) => ({ ...s, environmentAssetId: entry.id }));
      setStatusMessage(`Escenario/Prop 3D cargado: ${preset.name}`);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5">
      {/* Filter & Search */}
      <div className="space-y-2">
        <StudioSegmentedControl<FilterValue>
          size="sm"
          value={roleFilter}
          onChange={setRoleFilter}
          options={[
            { id: "all", label: "Todos" },
            { id: "avatar", label: "VRM" },
            { id: "animation", label: "VRMA" },
            { id: "accessory", label: "Props" },
            { id: "environment", label: "Escena" }
          ]}
        />
        <div className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-950/90 px-2.5 py-1.5 focus-within:border-sky-400/70">
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar CC0, MIT, Seed-san, casco..."
            className="w-full bg-transparent text-[11px] text-slate-100 placeholder-slate-500 outline-none"
          />
        </div>
      </div>

      {/* Preset Cards */}
      <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
        {filtered.length === 0 ? (
          <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 text-center text-[11px] text-slate-400">
            No se encontraron presets libres con ese filtro.
          </div>
        ) : (
          filtered.map((preset) => {
            const inLibrary = project.assets.some((a) => a.id === preset.id);
            return (
              <StudioCard key={preset.id} className="p-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2">
                    <div className="mt-0.5 rounded-md bg-slate-950/80 p-1.5 ring-1 ring-slate-800">
                      {getRoleIcon(preset.role)}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[11.5px] font-semibold text-slate-100">
                        {preset.name}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1">
                        <StudioBadge tone={getLicenseTone(preset.license)}>
                          {preset.license}
                        </StudioBadge>
                        <StudioBadge tone="slate">{preset.kind.toUpperCase()}</StudioBadge>
                        {preset.offlineBundled && (
                          <StudioBadge tone="emerald">Offline</StudioBadge>
                        )}
                        <span className="text-[10px] text-slate-500">{preset.sizeLabel}</span>
                      </div>
                    </div>
                  </div>
                  <a
                    href={preset.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    title={`Fuente oficial: ${preset.author}`}
                    className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-sky-300"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                <p className="text-[10.5px] leading-snug text-slate-400">{preset.description}</p>
                <div className="text-[10px] text-slate-500">
                  Autor: <span className="text-slate-300">{preset.author}</span>
                </div>

                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    className="studio-btn-primary flex-1 justify-center py-1 text-[11px]"
                    onClick={() => handleApplyPreset(preset)}
                  >
                    <Download className="h-3 w-3" /> Aplicar
                  </button>
                  <button
                    type="button"
                    className="studio-btn py-1 text-[11px]"
                    title="Añadir a Mi Biblioteca sin sobrescribir escena"
                    onClick={() => handleAddOnly(preset)}
                  >
                    <Plus className="h-3 w-3" /> {inLibrary ? "Actualiz." : "Biblioteca"}
                  </button>
                </div>
              </StudioCard>
            );
          })
        )}
      </div>
    </div>
  );
};
