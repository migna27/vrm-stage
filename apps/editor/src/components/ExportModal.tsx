import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  FileCode2,
  FolderOpen,
  FolderOutput,
  Package,
  Palette,
  X
} from "lucide-react";
import {
  GAME_UI_THEME_STYLES,
  resolveGameUiConfig,
  validateProject
} from "@vrmstage/project-schema";
import { useProjectStore } from "../store/useProjectStore";
import { PlatformBridge } from "../platform/PlatformBridge";

interface Props {
  open: boolean;
  onClose: () => void;
  onOpenGameSettings?: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export const ExportModal: React.FC<Props> = ({ open, onClose, onOpenGameSettings }) => {
  const { project, assetBlobs, setStatusMessage } = useProjectStore();
  const [exportingMode, setExportingMode] = useState<"html" | "zip" | "folder" | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exportedFolderPath, setExportedFolderPath] = useState<string | null>(null);

  const issues = useMemo(() => (open ? validateProject(project) : []), [open, project]);
  const ui = resolveGameUiConfig(project.gameUi, project.meta.genre);
  const uiTheme = GAME_UI_THEME_STYLES[ui.themePreset];
  const errors = issues.filter((i) => i.severity === "error");
  const warnings = issues.filter((i) => i.severity === "warning");

  const localStats = useMemo(() => {
    let localCount = 0;
    let totalBytes = 0;
    for (const asset of project.assets) {
      const blob = assetBlobs.get(asset.id);
      if (blob) {
        localCount++;
        totalBytes += blob.size;
      } else if (asset.url.startsWith("./") || asset.url.startsWith("/")) {
        localCount++;
        totalBytes += asset.sizeBytes ?? 0;
      }
    }
    return { localCount, totalBytes };
  }, [assetBlobs, project.assets]);

  if (!open) return null;

  const isDesktop = PlatformBridge.isDesktop();

  const handleExportHtml = async () => {
    setExportingMode("html");
    setResult(null);
    setErrorMsg(null);
    setExportedFolderPath(null);
    try {
      const { target, result: built } = await PlatformBridge.exportStandalonePlayableHtml(
        project,
        assetBlobs
      );
      setResult(
        `Juego HTML autónomo exportado: ${target} (${formatBytes(built.totalBytes)}, ${built.embeddedAssetCount} recurso(s) embebido(s)).`
      );
      setStatusMessage(`Juego HTML exportado: ${target}`);
    } catch (err) {
      setErrorMsg(`Error al exportar HTML jugable: ${String(err)}`);
    } finally {
      setExportingMode(null);
    }
  };

  const handleExportZip = async () => {
    setExportingMode("zip");
    setResult(null);
    setErrorMsg(null);
    setExportedFolderPath(null);
    try {
      const { target, result: built } = await PlatformBridge.exportWebPlayableZip(
        project,
        assetBlobs
      );
      setResult(
        `Paquete Web / itch.io exportado: ${target} (${formatBytes(built.totalBytes)}, ${built.assetCount} archivo(s) en assets/).`
      );
      setStatusMessage(`Paquete ZIP exportado: ${target}`);
    } catch (err) {
      setErrorMsg(`Error al exportar paquete ZIP: ${String(err)}`);
    } finally {
      setExportingMode(null);
    }
  };

  const handleExportFolder = async () => {
    setExportingMode("folder");
    setResult(null);
    setErrorMsg(null);
    setExportedFolderPath(null);
    try {
      const res = await PlatformBridge.exportDesktopPlayableFolder(project, assetBlobs);
      setExportedFolderPath(res.target);
      setResult(
        `Carpeta jugable exportada en: ${res.target} (${res.assetCount} recurso(s) local(es), incluye Jugar-Offline.html y lanzadores).`
      );
      setStatusMessage(`Carpeta exportada: ${res.target}`);
    } catch (err) {
      setErrorMsg(`Error al exportar carpeta jugable: ${String(err)}`);
    } finally {
      setExportingMode(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-sky-300">
            <Package className="h-4 w-4" /> Exportar Juego Jugable (Sin depender del repositorio)
          </div>
          <button className="studio-btn p-1" onClick={onClose}>
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-300 sm:grid-cols-2">
          <div>
            <strong>Proyecto:</strong> {project.meta.title}
          </div>
          <div>
            <strong>Escenas:</strong> {project.scenes.length} · <strong>Cinemáticas:</strong>{" "}
            {project.cinematics.length}
          </div>
          <div>
            <strong>Assets totales:</strong> {project.assets.length} ·{" "}
            <strong>Locales empaquetables:</strong> {localStats.localCount}
          </div>
          <div>
            <strong>Peso estimado de assets:</strong> {formatBytes(localStats.totalBytes)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2 sm:col-span-2">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full ring-1 ring-white/25"
                style={{ backgroundColor: ui.accentColor }}
              />
              <strong>Tema UI:</strong> {uiTheme.label} · velocidad <strong>{ui.textSpeed}</strong>
            </span>
            {onOpenGameSettings && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGameSettings();
                }}
                className="studio-btn py-1 text-[10.5px]"
              >
                <Palette className="h-3 w-3 text-amber-300" />
                Personalizar portada y UI
              </button>
            )}
          </div>
        </div>

        {/* Export Health Check */}
        <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
          <div className="font-semibold text-slate-200">Diagnóstico del Proyecto</div>
          {issues.length === 0 ? (
            <div className="flex items-center gap-1.5 text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              Todo listo para exportar · 0 errores, 0 advertencias
            </div>
          ) : (
            <div className="max-h-28 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
              <div className="text-slate-400">
                {errors.length} error(es) · {warnings.length} advertencia(s)
              </div>
              {issues.map((issue, idx) => (
                <div
                  key={`${issue.path}_${idx}`}
                  className={`flex items-start gap-1.5 rounded-md border px-2 py-1 ${
                    issue.severity === "error"
                      ? "border-rose-500/40 bg-rose-950/40 text-rose-200"
                      : "border-amber-500/40 bg-amber-950/35 text-amber-200"
                  }`}
                >
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-mono text-[9.5px] opacity-80">{issue.path}</div>
                    <div>{issue.message}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 3 Real Export Formats */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-sky-500/35 bg-sky-950/20 p-3 text-xs">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-sky-300">
                <FileCode2 className="h-4 w-4" /> HTML Único
              </div>
              <p className="text-[11px] leading-snug text-slate-300">
                Un solo archivo <code>.html</code> con motor, proyecto y assets embebidos. Doble clic para jugar offline sin servidor.
              </p>
            </div>
            <button
              className="studio-btn-primary w-full justify-center text-[11px]"
              onClick={handleExportHtml}
              disabled={exportingMode !== null}
            >
              {exportingMode === "html" ? "Empaquetando..." : "Exportar .html"}
            </button>
          </div>

          <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-indigo-500/35 bg-indigo-950/20 p-3 text-xs">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-indigo-300">
                <Archive className="h-4 w-4" /> Paquete Web / itch.io
              </div>
              <p className="text-[11px] leading-snug text-slate-300">
                Archivo <code>.zip</code> con <code>index.html</code>, <code>assets/</code>, lanzadores Windows/Mac/Linux y <code>LEEME.txt</code>.
              </p>
            </div>
            <button
              className="studio-btn w-full justify-center border-indigo-400/50 bg-indigo-500/20 text-[11px] text-indigo-100 hover:bg-indigo-500/30"
              onClick={handleExportZip}
              disabled={exportingMode !== null}
            >
              {exportingMode === "zip" ? "Comprimiendo..." : "Exportar .zip"}
            </button>
          </div>

          <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3 text-xs">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                <FolderOutput className="h-4 w-4" /> Carpeta Jugable
              </div>
              <p className="text-[11px] leading-snug text-slate-300">
                Crea una carpeta lista con el runtime integrado en escritorio, <code>Jugar-Offline.html</code> y scripts.
              </p>
            </div>
            <button
              className="studio-btn w-full justify-center border-emerald-400/50 bg-emerald-500/20 text-[11px] text-emerald-100 hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-45"
              onClick={handleExportFolder}
              disabled={!isDesktop || exportingMode !== null}
              title={
                isDesktop
                  ? "Exportar carpeta completa lista para jugar"
                  : "Disponible únicamente en la aplicación de escritorio VRMStage"
              }
            >
              {exportingMode === "folder" ? "Copiando..." : isDesktop ? "Exportar Carpeta" : "Solo Escritorio"}
            </button>
          </div>
        </div>

        {result && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/30 p-2.5 text-xs text-emerald-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{result}</span>
            </div>
            {exportedFolderPath && isDesktop && (
              <button
                className="studio-btn py-1 text-[11px]"
                onClick={() => void PlatformBridge.openFolderInExplorer(exportedFolderPath)}
              >
                <FolderOpen className="h-3.5 w-3.5 text-sky-300" /> Abrir carpeta
              </button>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/35 p-2.5 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button className="studio-btn" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
