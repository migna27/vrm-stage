import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, ExternalLink, RefreshCw, Sparkles, X } from "lucide-react";
import {
  checkForUpdates,
  getCurrentAppVersion,
  type AvailableUpdateInfo,
  type UpdateDownloadProgress
} from "../platform/UpdaterService";

interface Props {
  open: boolean;
  onClose: () => void;
  initialUpdate?: AvailableUpdateInfo | null;
  onUpdateDiscovered?: (info: AvailableUpdateInfo | null) => void;
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const UpdateModal: React.FC<Props> = ({
  open,
  onClose,
  initialUpdate,
  onUpdateDiscovered
}) => {
  const [currentVersion, setCurrentVersion] = useState("0.1.0");
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<AvailableUpdateInfo | null>(initialUpdate ?? null);
  const [progress, setProgress] = useState<UpdateDownloadProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    void getCurrentAppVersion().then(setCurrentVersion);
  }, []);

  useEffect(() => {
    if (!open) return;
    if (initialUpdate) {
      setUpdateInfo(initialUpdate);
      setCurrentVersion(initialUpdate.currentVersion);
      return;
    }
    void runCheck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const runCheck = async () => {
    setChecking(true);
    setErrorMsg(null);
    setProgress(null);
    try {
      const info = await checkForUpdates();
      setCurrentVersion(info.currentVersion);
      setUpdateInfo(info);
      onUpdateDiscovered?.(info.available ? info : null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "No se pudo conectar al servidor de actualizaciones. Verifica tu conexión a internet."
      );
    } finally {
      setChecking(false);
    }
  };

  const handleInstall = async () => {
    if (!updateInfo?.downloadAndInstall) return;
    setInstalling(true);
    setErrorMsg(null);
    try {
      await updateInfo.downloadAndInstall((p) => setProgress(p));
    } catch (err) {
      setErrorMsg(`Error al descargar o instalar la actualización: ${String(err)}`);
      setInstalling(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-sky-300">
            <Sparkles className="h-4 w-4" /> Actualizaciones de VRMStage
          </div>
          <button className="studio-btn p-1" onClick={onClose} disabled={installing}>
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-300">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Versión instalada</span>
            <span className="font-mono font-semibold text-sky-200">v{currentVersion}</span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-slate-400">Canal</span>
            <span className="text-[11px] text-emerald-300">
              {updateInfo?.isDesktopUpdater === false ? "Vista Navegador" : "Estable (Firma Ed25519)"}
            </span>
          </div>
        </div>

        {checking && (
          <div className="flex items-center gap-2 rounded-xl border border-sky-500/30 bg-sky-950/25 p-3 text-xs text-sky-200">
            <RefreshCw className="h-4 w-4 animate-spin" />
            Buscando nuevas versiones del motor...
          </div>
        )}

        {!checking && !errorMsg && updateInfo && !updateInfo.available && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-3 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>¡Ya tienes la última versión disponible (v{currentVersion})!</span>
          </div>
        )}

        {!checking && updateInfo?.available && (
          <div className="space-y-2.5 rounded-xl border border-indigo-500/40 bg-indigo-950/25 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-indigo-200">
                Nueva versión disponible: v{updateInfo.version}
              </span>
              {updateInfo.date && (
                <span className="text-[10px] text-slate-400">
                  {new Date(updateInfo.date).toLocaleDateString()}
                </span>
              )}
            </div>
            {updateInfo.notes && (
              <div className="max-h-32 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-950/70 p-2 text-[11px] text-slate-300">
                {updateInfo.notes}
              </div>
            )}
          </div>
        )}

        {installing && progress && (
          <div className="space-y-1.5 rounded-xl border border-sky-500/30 bg-slate-950/80 p-3 text-[11px] text-sky-200">
            <div className="flex items-center justify-between">
              <span>
                {progress.stage === "finished"
                  ? "Instalando y reiniciando..."
                  : "Descargando actualización..."}
              </span>
              <span className="font-mono">
                {progress.percent !== null ? `${progress.percent}%` : formatMb(progress.downloadedBytes)}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-400 transition-all"
                style={{ width: `${progress.percent ?? 30}%` }}
              />
            </div>
            {progress.totalBytes && (
              <div className="text-[10px] text-slate-400">
                {formatMb(progress.downloadedBytes)} / {formatMb(progress.totalBytes)}
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <button className="studio-btn" onClick={onClose} disabled={installing}>
            Cerrar
          </button>
          <button className="studio-btn" onClick={() => void runCheck()} disabled={checking || installing}>
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} /> Buscar de nuevo
          </button>
          {updateInfo?.available && updateInfo.isDesktopUpdater && updateInfo.downloadAndInstall && (
            <button
              className="studio-btn-primary"
              onClick={() => void handleInstall()}
              disabled={installing}
            >
              <Download className="h-3.5 w-3.5" />
              {installing ? "Instalando..." : "Descargar e instalar"}
            </button>
          )}
          {updateInfo?.available && !updateInfo.isDesktopUpdater && updateInfo.downloadUrl && (
            <a
              href={updateInfo.downloadUrl}
              target="_blank"
              rel="noreferrer"
              className="studio-btn-primary"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Descargar instalador
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
