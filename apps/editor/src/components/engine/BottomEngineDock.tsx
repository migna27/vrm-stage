import React, { useRef, useState } from "react";
import {
  Activity,
  Box,
  ChevronDown,
  Clapperboard,
  FolderOpen,
  Keyboard,
  Terminal,
  Trash2,
  Upload,
  User
} from "lucide-react";
import type { AssetEntry } from "@vrmstage/project-schema";
import { useProjectStore, type ConsoleLogLevel } from "../../store/useProjectStore";
import type { BottomDockTab } from "../../store/workspaceLayout";
import { PlatformBridge } from "../../platform/PlatformBridge";
import { CinematicTimelineView } from "./CinematicTimelineView";

export interface BottomEngineDockProps {
  activeTab: BottomDockTab;
  tutorialActive: boolean;
  onChangeTab: (tab: BottomDockTab) => void;
  onCollapse: () => void;
}

const SHORTCUT_GROUPS: { group: string; items: { keys: string; label: string }[] }[] = [
  {
    group: "Gizmo y Transformación",
    items: [
      { keys: "Q / Esc", label: "Seleccionar / ocultar gizmo" },
      { keys: "W / E / R", label: "Mover / Rotar / Escalar" },
      { keys: "X", label: "Alternar espacio Local / Global" },
      { keys: "G", label: "Activar / desactivar Snap" }
    ]
  },
  {
    group: "Cámara y Edición",
    items: [
      { keys: "F", label: "Enfocar objeto seleccionado" },
      { keys: "Ctrl+S", label: "Guardar proyecto" },
      { keys: "Ctrl+D", label: "Duplicar selección" },
      { keys: "Ctrl+Z / Shift+Z", label: "Deshacer / Rehacer" }
    ]
  },
  {
    group: "Motor y Exploración",
    items: [
      { keys: "Ctrl+K", label: "Paleta de comandos" },
      { keys: "Ctrl+B", label: "Mostrar / ocultar Inspector" },
      { keys: "E (Jugando)", label: "Interactuar con trigger (3ª Persona)" },
      { keys: "WASD + Shift", label: "Explorar en 3ª Persona" }
    ]
  }
];

function kindStyle(kind: AssetEntry["kind"]): string {
  switch (kind) {
    case "vrm":
      return "bg-sky-500/20 text-sky-300";
    case "glb":
      return "bg-emerald-500/20 text-emerald-300";
    case "vrma":
      return "bg-amber-500/20 text-amber-300";
    case "audio":
      return "bg-cyan-500/20 text-cyan-300";
    case "onnx":
      return "bg-rose-500/20 text-rose-300";
    default:
      return "bg-slate-700/80 text-slate-200";
  }
}

export const BottomEngineDock: React.FC<BottomEngineDockProps> = ({
  activeTab,
  tutorialActive,
  onChangeTab,
  onCollapse
}) => {
  const {
    project,
    selectedCharacterId,
    consoleLogs,
    clearConsoleLogs,
    addAsset,
    updateCharacter,
    updateActiveScene,
    updateSceneAudio,
    setActiveTab: setInspectorTab,
    setStatusMessage
  } = useProjectStore();

  const [logFilter, setLogFilter] = useState<"all" | ConsoleLogLevel>("all");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const errorCount = consoleLogs.filter((l) => l.level === "error").length;
  const filteredLogs =
    logFilter === "all" ? consoleLogs : consoleLogs.filter((l) => l.level === logFilter);

  const handleImportFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    let count = 0;
    for (const file of Array.from(files)) {
      const entry = PlatformBridge.fileToAssetEntry(file);
      addAsset(entry, file);
      count++;
    }
    setStatusMessage(`Se importaron ${count} recurso(s) desde el panel inferior.`);
  };

  const quickApplyAsset = (asset: AssetEntry) => {
    if (asset.kind === "vrm" && selectedCharacterId) {
      updateCharacter(selectedCharacterId, (c) => ({ ...c, assetId: asset.id }));
      setStatusMessage(`Avatar aplicado: ${asset.name}`);
    } else if (asset.kind === "glb") {
      updateActiveScene((s) => ({ ...s, environmentAssetId: asset.id }));
      setStatusMessage(`Escenario GLB aplicado: ${asset.name}`);
    } else if (asset.kind === "vrma" && selectedCharacterId) {
      updateCharacter(selectedCharacterId, (c) => ({ ...c, animation: `vrma:${asset.id}` }));
      setStatusMessage(`Animación VRMA aplicada: ${asset.name}`);
    } else if (asset.kind === "audio") {
      updateSceneAudio({ bgmAssetId: asset.id });
      setStatusMessage(`Audio BGM asignado: ${asset.name}`);
    } else {
      setInspectorTab("assets");
    }
  };

  return (
    <section
      data-tutorial-anchor="bottom-dock"
      aria-label="Panel inferior del motor"
      className={`flex h-full min-h-0 flex-col border-t border-[#242b38] bg-[#0f131b] text-[11px] ${
        tutorialActive ? "tutorial-anchor-active" : ""
      }`}
    >
      {/* Tab bar */}
      <div className="flex h-7 shrink-0 items-center justify-between border-b border-[#202735] bg-[#141923] px-1.5">
        <div role="tablist" aria-label="Pestañas del panel inferior" className="flex items-center gap-0.5">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "console"}
            onClick={() => onChangeTab("console")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-2 py-0.5 text-[10.5px] font-medium transition ${
              activeTab === "console"
                ? "bg-[#0f131b] text-sky-200 ring-1 ring-[#2e384b]"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Terminal className="h-3 w-3" aria-hidden="true" />
            <span>Consola</span>
            <span className="rounded bg-slate-800 px-1 font-mono text-[9px] text-slate-300">
              {consoleLogs.length}
            </span>
            {errorCount > 0 && (
              <span className="rounded bg-rose-500/25 px-1 font-mono text-[9px] text-rose-300">
                {errorCount}!
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "timeline"}
            onClick={() => onChangeTab("timeline")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-2 py-0.5 text-[10.5px] font-medium transition ${
              activeTab === "timeline"
                ? "bg-[#0f131b] text-sky-200 ring-1 ring-[#2e384b]"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Clapperboard className="h-3 w-3" aria-hidden="true" />
            <span>Timeline</span>
            <span className="rounded bg-slate-800 px-1 font-mono text-[9px] text-slate-300">
              {project.cinematics.reduce((sum, c) => sum + c.steps.length, 0)}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "assets"}
            onClick={() => onChangeTab("assets")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-2 py-0.5 text-[10.5px] font-medium transition ${
              activeTab === "assets"
                ? "bg-[#0f131b] text-sky-200 ring-1 ring-[#2e384b]"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <FolderOpen className="h-3 w-3" aria-hidden="true" />
            <span>Recursos</span>
            <span className="rounded bg-slate-800 px-1 font-mono text-[9px] text-slate-300">
              {project.assets.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "shortcuts"}
            onClick={() => onChangeTab("shortcuts")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-2 py-0.5 text-[10.5px] font-medium transition ${
              activeTab === "shortcuts"
                ? "bg-[#0f131b] text-sky-200 ring-1 ring-[#2e384b]"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Keyboard className="h-3 w-3" aria-hidden="true" />
            <span>Atajos</span>
          </button>
        </div>

        {/* Right controls */}
        <div className="flex items-center gap-1">
          {activeTab === "console" && (
            <>
              {(["all", "info", "error"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLogFilter(lvl)}
                  className={`cursor-pointer rounded px-1.5 py-0.5 text-[9.5px] font-medium transition ${
                    logFilter === lvl
                      ? "bg-sky-500/20 text-sky-200"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {lvl === "all" ? "Todos" : lvl === "info" ? "Info" : "Errores"}
                </button>
              ))}
              <button
                type="button"
                title="Limpiar consola"
                onClick={clearConsoleLogs}
                className="engine-tool-btn p-1 text-slate-400"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
              </button>
            </>
          )}

          {activeTab === "assets" && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  handleImportFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="engine-tool-btn px-1.5 py-0.5 text-[10px] text-sky-300"
              >
                <Upload className="h-3 w-3" aria-hidden="true" />
                <span>Importar</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab("assets")}
                className="engine-tool-btn px-1.5 py-0.5 text-[10px]"
              >
                <span>Ver catálogo</span>
              </button>
            </>
          )}

          <button
            type="button"
            title="Plegar panel inferior"
            aria-label="Plegar panel inferior"
            onClick={onCollapse}
            className="engine-tool-btn p-1 text-slate-400"
          >
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Tab Body */}
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {activeTab === "timeline" && <CinematicTimelineView />}

        {activeTab === "console" && (
          <div className="space-y-0.5 font-mono text-[10.5px]">
            {filteredLogs.length === 0 ? (
              <div className="flex h-full items-center gap-2 px-2 py-4 text-slate-500">
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sin registros para el filtro seleccionado.</span>
              </div>
            ) : (
              [...filteredLogs].reverse().map((entry) => (
                <div
                  key={entry.id}
                  className={`flex items-start gap-2 rounded px-2 py-0.5 ${
                    entry.level === "error"
                      ? "bg-rose-500/10 text-rose-200"
                      : entry.level === "warn"
                        ? "bg-amber-500/10 text-amber-200"
                        : "text-slate-300 hover:bg-slate-800/40"
                  }`}
                >
                  <span className="shrink-0 text-slate-500 tabular-nums">{entry.timestamp}</span>
                  <span
                    className={`shrink-0 rounded px-1 text-[9px] font-semibold uppercase ${
                      entry.level === "error"
                        ? "bg-rose-500/25 text-rose-300"
                        : entry.level === "warn"
                          ? "bg-amber-500/25 text-amber-300"
                          : "bg-slate-800 text-sky-300"
                    }`}
                  >
                    {entry.scope}
                  </span>
                  <span className="min-w-0 break-words">{entry.message}</span>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "assets" && (
          <div>
            {project.assets.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-5 text-center text-slate-500">
                <Box className="h-5 w-5" aria-hidden="true" />
                <p className="text-[11px]">
                  No hay recursos importados. Arrastra archivos <code>.vrm</code>, <code>.glb</code>,{" "}
                  <code>.vrma</code> o audio al viewport, o abre{" "}
                  <button
                    type="button"
                    onClick={() => setInspectorTab("assets")}
                    className="cursor-pointer text-sky-400 underline hover:text-sky-300"
                  >
                    Presets Libres
                  </button>
                  .
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {project.assets.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => quickApplyAsset(asset)}
                    title={`Aplicar recurso ${asset.name}`}
                    className="flex cursor-pointer flex-col items-start gap-1 rounded border border-[#232b3a] bg-[#141923] p-2 text-left transition hover:border-sky-500/60 hover:bg-[#19202d]"
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span
                        className={`rounded px-1.5 py-px font-mono text-[9px] font-semibold uppercase ${kindStyle(
                          asset.kind
                        )}`}
                      >
                        {asset.kind}
                      </span>
                      {asset.kind === "vrm" && <User className="h-3 w-3 text-slate-500" />}
                    </div>
                    <span className="w-full truncate text-[10.5px] font-medium text-slate-200">
                      {asset.name}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "shortcuts" && (
          <div className="grid gap-3 sm:grid-cols-3">
            {SHORTCUT_GROUPS.map((group) => (
              <div key={group.group} className="space-y-1">
                <div className="text-[10px] font-semibold tracking-wider text-sky-300 uppercase">
                  {group.group}
                </div>
                {group.items.map((item) => (
                  <div
                    key={item.keys}
                    className="flex items-center justify-between gap-2 rounded bg-[#141923] px-2 py-1"
                  >
                    <span className="truncate text-slate-300">{item.label}</span>
                    <kbd className="shrink-0 rounded border border-[#2b3446] bg-[#0b0e14] px-1.5 py-px font-mono text-[9.5px] text-slate-300">
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
