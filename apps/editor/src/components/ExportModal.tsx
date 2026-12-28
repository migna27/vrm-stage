import React, { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileCode2, Package, X } from "lucide-react";
import { validateProject } from "@vrmstage/project-schema";
import { useProjectStore } from "../store/useProjectStore";
import { PlatformBridge } from "../platform/PlatformBridge";

interface Props {
  open: boolean;
  onClose: () => void;
}

export const ExportModal: React.FC<Props> = ({ open, onClose }) => {
  const { project, assetBlobs, setStatusMessage } = useProjectStore();
  const [exporting, setExporting] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const issues = useMemo(() => (open ? validateProject(project) : []), [open, project]);
  const errors = issues.filter((i) => i.severity === "error");
  const warnings = issues.filter((i) => i.severity === "warning");

  if (!open) return null;

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await PlatformBridge.exportPlayableBundle(project, assetBlobs);
      setResult(
        res.mode === "desktop_folder"
          ? `Paquete jugable exportado en: ${res.target}`
          : `Manifiesto portable descargado: ${res.target}`
      );
      setStatusMessage(`Exportación lista: ${res.target}`);
    } catch (err) {
      setResult(`Error al exportar: ${String(err)}`);
    } finally {
      setExporting(false);
    }
  };

  const handleExportHtmlLauncher = () => {
    try {
      const target = PlatformBridge.exportStandaloneHtmlLauncher(project);
      setResult(`Lanzador HTML portable descargado: ${target}`);
      setStatusMessage(`Lanzador HTML exportado: ${target}`);
    } catch (err) {
      setResult(`Error al generar lanzador HTML: ${String(err)}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-sky-300">
            <Package className="h-4 w-4" /> Exportar Juego Jugable (VRMStage Player)
          </div>
          <button className="studio-btn p-1" onClick={onClose}>
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-300">
          <div>
            <strong>Proyecto:</strong> {project.meta.title}
          </div>
          <div>
            <strong>Escenas:</strong> {project.scenes.length} · <strong>Recursos incluidos:</strong>{" "}
            {project.assets.length} · <strong>Cinemáticas:</strong> {project.cinematics.length}
          </div>
          <div>
            <strong>Entorno actual:</strong>{" "}
            {PlatformBridge.isDesktop()
              ? "Escritorio Tauri v2 (exporta carpeta completa con project.vrmproj.json + assets/)"
              : "Vista Navegador (descarga project.vrmproj.json portable listo para apps/player)"}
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
            <div className="max-h-32 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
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

        <div className="rounded-xl border border-sky-500/20 bg-sky-950/20 p-3 text-[11px] text-slate-300">
          <div className="mb-1 font-semibold text-sky-300">Compilar ejecutable de PC (.exe / .AppImage / .dmg)</div>
          <code className="block rounded bg-slate-950 p-2 font-mono text-[10px] text-emerald-300">
            pnpm build:player && pnpm tauri:build
          </code>
        </div>

        {result && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/30 p-2.5 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> {result}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <button className="studio-btn" onClick={onClose}>
            Cerrar
          </button>
          <button className="studio-btn" onClick={handleExportHtmlLauncher}>
            <FileCode2 className="h-3.5 w-3.5 text-indigo-300" /> Lanzador Web (.html)
          </button>
          <button className="studio-btn-primary" onClick={handleExport} disabled={exporting}>
            <Download className="h-3.5 w-3.5" /> {exporting ? "Exportando..." : "Exportar Paquete"}
          </button>
        </div>
      </div>
    </div>
  );
};
