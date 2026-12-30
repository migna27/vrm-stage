import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  Bookmark,
  Box,
  Camera,
  Crosshair,
  Grid3x3,
  MapPin,
  Plus,
  RotateCcw,
  Trash2
} from "lucide-react";
import type { CameraBookmark } from "@vrmstage/project-schema";
import type { CameraAxisView, RenderStats } from "@vrmstage/engine-core";
import type { EditorGizmoMode, EditorGizmoSpace } from "../../store/useProjectStore";
import { ViewportAxisGizmo } from "./ViewportAxisGizmo";

export interface ViewportOverlayControlsProps {
  sceneName: string;
  selectionLabel: string;
  selectionPosition: [number, number, number] | null;
  gizmoMode: EditorGizmoMode;
  gizmoSpace: EditorGizmoSpace;
  gizmoSnapEnabled: boolean;
  showGrid: boolean;
  showColliderHelpers: boolean;
  showTriggerHelpers: boolean;
  showStats: boolean;
  fps: number;
  renderStats: RenderStats | null;
  cameraFov: number;
  cameraSpeed: number;
  cameraBookmarks: CameraBookmark[];
  tutorialActive: boolean;
  onToggleGrid: () => void;
  onToggleColliders: () => void;
  onToggleTriggers: () => void;
  onToggleStats: () => void;
  onSetCameraFov: (fov: number) => void;
  onSetCameraSpeed: (speed: number) => void;
  onFocusSelected: () => void;
  onSnapCameraView: (view: CameraAxisView) => void;
  onResetCamera: () => void;
  onCaptureBookmark: () => void;
  onSelectBookmark: (bookmark: CameraBookmark) => void;
  onRemoveBookmark: (bookmarkId: string) => void;
}

const MODE_LABELS: Record<EditorGizmoMode, string> = {
  off: "Sel",
  translate: "Mover",
  rotate: "Rotar",
  scale: "Escalar"
};

export const ViewportOverlayControls: React.FC<ViewportOverlayControlsProps> = ({
  sceneName,
  selectionLabel,
  selectionPosition,
  gizmoMode,
  gizmoSpace,
  gizmoSnapEnabled,
  showGrid,
  showColliderHelpers,
  showTriggerHelpers,
  showStats,
  fps,
  renderStats,
  cameraFov,
  cameraSpeed,
  cameraBookmarks,
  tutorialActive,
  onToggleGrid,
  onToggleColliders,
  onToggleTriggers,
  onToggleStats,
  onSetCameraFov,
  onSetCameraSpeed,
  onFocusSelected,
  onSnapCameraView,
  onResetCamera,
  onCaptureBookmark,
  onSelectBookmark,
  onRemoveBookmark
}) => {
  const [cameraOpen, setCameraOpen] = useState(false);
  const camRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!cameraOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (camRef.current && !camRef.current.contains(e.target as Node)) {
        setCameraOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [cameraOpen]);

  return (
    <>
      {tutorialActive && (
        <div className="pointer-events-none absolute inset-0 z-20 tutorial-anchor-active" />
      )}

      {/* Top-left: Scene / Selection Readout */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 flex flex-wrap items-center gap-1.5 rounded-md border border-[#2a3242]/90 bg-[#0d1118]/85 px-2.5 py-1 text-[10px] text-slate-300 backdrop-blur-sm">
        <span className="font-semibold text-sky-300">{sceneName}</span>
        <span className="text-slate-600">›</span>
        <span className="font-medium text-slate-100">{selectionLabel}</span>
        {selectionPosition && (
          <span className="hidden font-mono text-[9.5px] text-slate-400 tabular-nums sm:inline">
            ({selectionPosition[0].toFixed(2)}, {selectionPosition[1].toFixed(2)},{" "}
            {selectionPosition[2].toFixed(2)})
          </span>
        )}
        <span className="rounded bg-slate-800/90 px-1 py-px font-mono text-[9px] text-slate-300">
          {MODE_LABELS[gizmoMode]} · {gizmoSpace === "local" ? "L" : "G"}
          {gizmoSnapEnabled ? " · Snap" : ""}
        </span>
      </div>

      {/* Top-right: Viewport Overlays Strip */}
      <div
        role="toolbar"
        aria-label="Opciones del viewport 3D"
        className="absolute top-2.5 right-2.5 z-20 flex items-center gap-0.5 rounded-md border border-[#2a3242]/90 bg-[#0d1118]/85 p-0.5 backdrop-blur-sm"
      >
        <button
          type="button"
          aria-pressed={showGrid}
          title="Mostrar u ocultar rejilla 3D del viewport"
          onClick={onToggleGrid}
          className="engine-tool-btn px-1.5 text-[10px]"
        >
          <Grid3x3 className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Rejilla</span>
        </button>

        <button
          type="button"
          aria-pressed={showColliderHelpers}
          title="Mostrar u ocultar colisionadores wireframe"
          onClick={onToggleColliders}
          className="engine-tool-btn px-1.5 text-[10px]"
        >
          <Box className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Colis.</span>
        </button>

        <button
          type="button"
          aria-pressed={showTriggerHelpers}
          title="Mostrar u ocultar zonas Trigger 3D"
          onClick={onToggleTriggers}
          className="engine-tool-btn px-1.5 text-[10px]"
        >
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Triggers</span>
        </button>

        <button
          type="button"
          aria-pressed={showStats}
          title="Mostrar u ocultar estadísticas GPU"
          onClick={onToggleStats}
          className="engine-tool-btn px-1.5 text-[10px]"
        >
          <Activity className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">Stats</span>
        </button>

        <span role="separator" aria-orientation="vertical" className="engine-divider mx-0.5" />

        <div ref={camRef} className="relative">
          <button
            type="button"
            aria-expanded={cameraOpen}
            aria-label="Ajustes de cámara"
            title="FOV, velocidad de cámara y enfoque"
            onClick={() => setCameraOpen((v) => !v)}
            className="engine-tool-btn px-1.5 text-[10px]"
          >
            <Camera className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            <span className="hidden sm:inline font-mono">{cameraFov}°</span>
          </button>

          {cameraOpen && (
            <div className="absolute top-full right-0 z-50 mt-1.5 w-56 rounded-md border border-[#30394c] bg-[#141923] p-3 text-[11px] shadow-2xl">
              <div className="mb-2 border-b border-[#252c3a] pb-1 font-semibold text-slate-100">
                Cámara del Viewport
              </div>
              <div className="space-y-2.5">
                <label className="block space-y-1 text-slate-300">
                  <div className="flex justify-between">
                    <span>Campo de visión (FOV)</span>
                    <span className="font-mono text-[10px] text-sky-300 tabular-nums">
                      {cameraFov}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={90}
                    step={1}
                    value={cameraFov}
                    onChange={(e) => onSetCameraFov(parseInt(e.target.value, 10))}
                    className="w-full cursor-pointer accent-sky-400"
                  />
                </label>

                <label className="block space-y-1 text-slate-300">
                  <div className="flex justify-between">
                    <span>Velocidad órbita</span>
                    <span className="font-mono text-[10px] text-sky-300 tabular-nums">
                      {cameraSpeed.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={3}
                    step={0.05}
                    value={cameraSpeed}
                    onChange={(e) => onSetCameraSpeed(parseFloat(e.target.value))}
                    className="w-full cursor-pointer accent-sky-400"
                  />
                </label>

                <div className="grid grid-cols-2 gap-1.5 border-t border-[#252c3a] pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onFocusSelected();
                      setCameraOpen(false);
                    }}
                    className="studio-btn py-1 text-[10.5px]"
                  >
                    <Crosshair className="h-3 w-3 text-sky-400" />
                    Enfocar (F)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSetCameraFov(38);
                      onSetCameraSpeed(1);
                      onResetCamera();
                      setCameraOpen(false);
                    }}
                    className="studio-btn py-1 text-[10.5px]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reiniciar
                  </button>
                </div>

                {/* Marcadores de Escena */}
                <div className="border-t border-[#252c3a] pt-2">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="flex items-center gap-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                      <Bookmark className="h-3 w-3 text-sky-400" aria-hidden="true" />
                      Marcadores ({cameraBookmarks.length})
                    </span>
                    <button
                      type="button"
                      title="Guardar vista actual como marcador"
                      onClick={onCaptureBookmark}
                      className="inline-flex cursor-pointer items-center gap-0.5 rounded bg-sky-500/20 px-1.5 py-0.5 text-[9.5px] font-medium text-sky-200 hover:bg-sky-500/35"
                    >
                      <Plus className="h-2.5 w-2.5" aria-hidden="true" />
                      Guardar
                    </button>
                  </div>
                  {cameraBookmarks.length === 0 ? (
                    <div className="text-[10px] text-slate-500">Sin vistas guardadas en esta escena.</div>
                  ) : (
                    <div className="max-h-32 space-y-1 overflow-y-auto pr-0.5">
                      {cameraBookmarks.map((bm) => (
                        <div
                          key={bm.id}
                          className="group flex items-center justify-between gap-1 rounded bg-[#0c1017] px-1.5 py-1 hover:bg-slate-800/80"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onSelectBookmark(bm);
                              setCameraOpen(false);
                            }}
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left text-[10.5px] text-slate-200"
                          >
                            <Camera className="h-2.5 w-2.5 shrink-0 text-sky-400" aria-hidden="true" />
                            <span className="truncate">{bm.name}</span>
                          </button>
                          <button
                            type="button"
                            title="Eliminar marcador"
                            onClick={() => onRemoveBookmark(bm.id)}
                            className="cursor-pointer rounded p-0.5 text-slate-500 opacity-0 transition hover:text-rose-300 group-hover:opacity-100"
                          >
                            <Trash2 className="h-2.5 w-2.5" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Interactive 3D Axis Orientation Gizmo (ViewCube) */}
      <ViewportAxisGizmo onSnapView={onSnapCameraView} onResetCamera={onResetCamera} />

      {/* Bottom-right: GPU Telemetry HUD */}
      {showStats && (
        <div className="pointer-events-none absolute right-2.5 bottom-2.5 z-20 rounded-md border border-[#262e3d]/90 bg-[#0c1017]/80 px-2.5 py-1.5 font-mono text-[9.5px] text-slate-300 tabular-nums backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <span>
              FPS <strong className="text-emerald-400">{fps}</strong>
            </span>
            {renderStats && (
              <>
                <span>
                  DC <strong className="text-sky-300">{renderStats.drawCalls}</strong>
                </span>
                <span>
                  Tris{" "}
                  <strong className="text-amber-300">
                    {renderStats.triangles.toLocaleString("es-ES")}
                  </strong>
                </span>
                <span className="hidden sm:inline">
                  Geo <strong className="text-slate-100">{renderStats.geometries}</strong>
                </span>
                <span className="hidden sm:inline">
                  Tex <strong className="text-slate-100">{renderStats.textures}</strong>
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};
