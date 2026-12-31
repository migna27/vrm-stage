import React, { useEffect, useRef, useState } from "react";
import {
  BrainCircuit,
  ChevronDown,
  Copy,
  Crosshair,
  Gamepad2,
  Globe,
  Layers,
  Magnet,
  Maximize2,
  MousePointer2,
  Move,
  Package,
  Play,
  Redo2,
  RotateCcw,
  RotateCw,
  SkipForward,
  Square,
  Undo2,
  Volume2,
  VolumeX
} from "lucide-react";
import type {
  AspectRatioPreset,
  CameraPresetName,
  QualityPreset
} from "@vrmstage/project-schema";
import type { EditorGizmoMode, EditorGizmoSpace, EditorGizmoTargetKind } from "../../store/useProjectStore";

export interface EngineToolbarProps {
  gizmoMode: EditorGizmoMode;
  gizmoTargetKind: EditorGizmoTargetKind;
  gizmoSpace: EditorGizmoSpace;
  gizmoSnapEnabled: boolean;
  gizmoTranslateSnap: number;
  gizmoRotateSnapDeg: number;
  gizmoScaleSnap: number;
  gizmoSize: number;
  hasSelectedAttachment: boolean;
  hasSelection: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  isPlaying: boolean;
  isThirdPerson: boolean;
  aiSimulationActive: boolean;
  aspectRatio: AspectRatioPreset;
  quality: QualityPreset;
  audioMuted: boolean;
  toolbarTutorialActive: boolean;
  playTutorialActive: boolean;
  onSetGizmoMode: (mode: EditorGizmoMode) => void;
  onSetGizmoTargetKind: (kind: EditorGizmoTargetKind) => void;
  onToggleGizmoSpace: () => void;
  onToggleGizmoSnap: () => void;
  onSetGizmoTranslateSnap: (step: number) => void;
  onSetGizmoRotateSnapDeg: (deg: number) => void;
  onSetGizmoScaleSnap: (step: number) => void;
  onSetGizmoSize: (size: number) => void;
  onFocusSelected: () => void;
  onDuplicateSelected: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onTogglePlay: () => void;
  onPlayFromHere: () => void;
  onToggleThirdPerson: () => void;
  onToggleAiSimulation: () => void;
  onResetGameplay: () => void;
  onApplyCameraPreset: (preset: CameraPresetName) => void;
  onChangeAspectRatio: (preset: AspectRatioPreset) => void;
  onChangeQuality: (quality: QualityPreset) => void;
  onToggleAudioMute: () => void;
  onOpenExport: () => void;
}

const CAMERA_PRESETS: { id: CameraPresetName; label: string }[] = [
  { id: "closeup", label: "Rostro" },
  { id: "medium", label: "Medio" },
  { id: "wide", label: "General" },
  { id: "over_shoulder", label: "Hombro" }
];

export const EngineToolbar: React.FC<EngineToolbarProps> = ({
  gizmoMode,
  gizmoTargetKind,
  gizmoSpace,
  gizmoSnapEnabled,
  gizmoTranslateSnap,
  gizmoRotateSnapDeg,
  gizmoScaleSnap,
  gizmoSize,
  hasSelectedAttachment,
  hasSelection,
  canUndo,
  canRedo,
  undoLabel,
  redoLabel,
  isPlaying,
  isThirdPerson,
  aiSimulationActive,
  aspectRatio,
  quality,
  audioMuted,
  toolbarTutorialActive,
  playTutorialActive,
  onSetGizmoMode,
  onSetGizmoTargetKind,
  onToggleGizmoSpace,
  onToggleGizmoSnap,
  onSetGizmoTranslateSnap,
  onSetGizmoRotateSnapDeg,
  onSetGizmoScaleSnap,
  onSetGizmoSize,
  onFocusSelected,
  onDuplicateSelected,
  onUndo,
  onRedo,
  onTogglePlay,
  onPlayFromHere,
  onToggleThirdPerson,
  onToggleAiSimulation,
  onResetGameplay,
  onApplyCameraPreset,
  onChangeAspectRatio,
  onChangeQuality,
  onToggleAudioMute,
  onOpenExport
}) => {
  const [snapPopoverOpen, setSnapPopoverOpen] = useState(false);
  const snapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!snapPopoverOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (snapRef.current && !snapRef.current.contains(e.target as Node)) {
        setSnapPopoverOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [snapPopoverOpen]);

  return (
    <div
      role="toolbar"
      aria-label="Barra de herramientas del motor"
      data-tutorial-anchor="toolbar"
      className={`flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[#252c3a] bg-[#121620] px-2 ${
        toolbarTutorialActive ? "tutorial-anchor-active" : ""
      }`}
    >
      {/* Left: Transform tools, Target, Space, Snap, Focus, Duplicate, History */}
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]">
        <div role="group" aria-label="Herramientas de transformación" className="flex items-center gap-0.5 rounded bg-[#0c1017] p-0.5 ring-1 ring-[#232a38]">
          <button
            type="button"
            aria-pressed={gizmoMode === "off"}
            aria-label="Seleccionar (Q)"
            title="Seleccionar / ocultar gizmo (Q o Esc)"
            onClick={() => onSetGizmoMode("off")}
            className="engine-tool-btn"
          >
            <MousePointer2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-pressed={gizmoMode === "translate"}
            aria-label="Mover (W)"
            title="Mover (W)"
            onClick={() => onSetGizmoMode("translate")}
            className="engine-tool-btn"
          >
            <Move className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-pressed={gizmoMode === "rotate"}
            aria-label="Rotar (E)"
            title="Rotar (E)"
            onClick={() => onSetGizmoMode("rotate")}
            className="engine-tool-btn"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-pressed={gizmoMode === "scale"}
            aria-label="Escalar (R)"
            title="Escalar (R)"
            onClick={() => onSetGizmoMode("scale")}
            className="engine-tool-btn"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <span role="separator" aria-orientation="vertical" className="engine-divider" />

        {/* Gizmo target selector */}
        <div role="group" aria-label="Objetivo del gizmo" className="flex items-center gap-0.5 rounded bg-[#0c0e13] p-0.5 ring-1 ring-[#262b38]">
          <button
            type="button"
            aria-pressed={gizmoTargetKind === "character"}
            title="Manipular avatar seleccionado"
            onClick={() => onSetGizmoTargetKind("character")}
            className="engine-tool-btn px-2 text-[10px]"
          >
            Avatar
          </button>
          <button
            type="button"
            aria-pressed={gizmoTargetKind === "attachment"}
            disabled={!hasSelectedAttachment}
            title="Manipular accesorio acoplado"
            onClick={() => onSetGizmoTargetKind("attachment")}
            className="engine-tool-btn px-2 text-[10px]"
          >
            Accesorio
          </button>
          {gizmoTargetKind === "light" && (
            <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-200 ring-1 ring-amber-400/40">
              Luz
            </span>
          )}
          {gizmoTargetKind === "collider" && (
            <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-medium text-cyan-200 ring-1 ring-cyan-400/40">
              Colis.
            </span>
          )}
          {gizmoTargetKind === "trigger" && (
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-200 ring-1 ring-emerald-400/40">
              Trigger
            </span>
          )}
          {gizmoTargetKind === "prop" && (
            <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-medium text-violet-200 ring-1 ring-violet-400/40">
              Prop
            </span>
          )}
        </div>

        {/* Space & Snap */}
        <div role="group" aria-label="Precisión del gizmo" className="flex items-center gap-0.5">
          <button
            type="button"
            aria-pressed={gizmoSpace === "world"}
            title={`Cambiar espacio Local/Global (X). Actual: ${gizmoSpace === "local" ? "Local" : "Global"}`}
            onClick={onToggleGizmoSpace}
            className="engine-tool-btn px-1.5 text-[10px]"
          >
            {gizmoSpace === "world" ? (
              <Globe className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            ) : (
              <Layers className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            )}
            <span className="hidden lg:inline">{gizmoSpace === "local" ? "Local" : "Global"}</span>
          </button>

          <div ref={snapRef} className="relative flex items-center">
            <button
              type="button"
              aria-pressed={gizmoSnapEnabled}
              title="Activar/desactivar Snap a cuadrícula (G)"
              onClick={onToggleGizmoSnap}
              className="engine-tool-btn rounded-r-none px-1.5 text-[10px]"
            >
              <Magnet className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Snap</span>
            </button>
            <button
              type="button"
              aria-label="Configurar pasos de Snap y tamaño del gizmo"
              aria-expanded={snapPopoverOpen}
              title="Configurar Snap y tamaño del gizmo"
              onClick={() => setSnapPopoverOpen((v) => !v)}
              className="engine-tool-btn rounded-l-none border-l border-[#262d3b] px-1"
            >
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            </button>

            {snapPopoverOpen && (
              <div className="fixed top-[68px] left-auto z-50 w-64 rounded-md border border-[#30394c] bg-[#141923] p-3 text-[11px] shadow-2xl">
                <div className="mb-2 flex items-center justify-between border-b border-[#252c3a] pb-1.5">
                  <span className="font-semibold text-slate-100">Precisión de Transformación</span>
                  <button
                    type="button"
                    onClick={onToggleGizmoSnap}
                    className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      gizmoSnapEnabled
                        ? "bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/50"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {gizmoSnapEnabled ? "ACTIVO" : "APAGADO"}
                  </button>
                </div>
                <div className="space-y-2">
                  <label className="flex items-center justify-between gap-2 text-slate-300">
                    <span>Paso traslación (m)</span>
                    <input
                      type="number"
                      min={0.01}
                      max={5}
                      step={0.05}
                      value={gizmoTranslateSnap}
                      onChange={(e) => onSetGizmoTranslateSnap(parseFloat(e.target.value) || 0.25)}
                      className="studio-input w-20 py-0.5 text-right font-mono text-[10.5px]"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 text-slate-300">
                    <span>Paso rotación (°)</span>
                    <input
                      type="number"
                      min={1}
                      max={90}
                      step={5}
                      value={gizmoRotateSnapDeg}
                      onChange={(e) => onSetGizmoRotateSnapDeg(parseFloat(e.target.value) || 15)}
                      className="studio-input w-20 py-0.5 text-right font-mono text-[10.5px]"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 text-slate-300">
                    <span>Paso escala</span>
                    <input
                      type="number"
                      min={0.01}
                      max={1}
                      step={0.05}
                      value={gizmoScaleSnap}
                      onChange={(e) => onSetGizmoScaleSnap(parseFloat(e.target.value) || 0.1)}
                      className="studio-input w-20 py-0.5 text-right font-mono text-[10.5px]"
                    />
                  </label>
                  <label className="block space-y-1 border-t border-[#252c3a] pt-2 text-slate-300">
                    <div className="flex justify-between">
                      <span>Tamaño del gizmo</span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {Math.round(gizmoSize * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.35}
                      max={1.5}
                      step={0.05}
                      value={gizmoSize}
                      onChange={(e) => onSetGizmoSize(parseFloat(e.target.value))}
                      className="w-full cursor-pointer accent-sky-400"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>

        <span role="separator" aria-orientation="vertical" className="engine-divider" />

        {/* Quick actions */}
        <div role="group" aria-label="Acciones de selección e historial" className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label="Enfocar seleccionado (F)"
            title="Enfocar seleccionado (F)"
            onClick={onFocusSelected}
            className="engine-tool-btn"
          >
            <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Duplicar selección (Ctrl+D)"
            title="Duplicar selección (Ctrl+D)"
            disabled={!hasSelection}
            onClick={onDuplicateSelected}
            className="engine-tool-btn"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Deshacer"
            title={undoLabel ? `Deshacer: ${undoLabel} (Ctrl+Z)` : "Deshacer (Ctrl+Z)"}
            disabled={!canUndo}
            onClick={onUndo}
            className="engine-tool-btn"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Rehacer"
            title={redoLabel ? `Rehacer: ${redoLabel} (Ctrl+Shift+Z)` : "Rehacer (Ctrl+Shift+Z)"}
            disabled={!canRedo}
            onClick={onRedo}
            className="engine-tool-btn"
          >
            <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Center: Playtest Cluster */}
      <div
        role="group"
        aria-label="Controles de ejecución"
        data-tutorial-anchor="play-controls"
        className={`flex shrink-0 items-center gap-1 rounded-md bg-[#0b0e14] p-0.5 ring-1 ring-[#252d3c] ${
          playTutorialActive ? "tutorial-anchor-active" : ""
        }`}
      >
        <button
          type="button"
          onClick={onTogglePlay}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-semibold transition ${
            isPlaying
              ? "bg-rose-500/25 text-rose-200 ring-1 ring-rose-400/60 hover:bg-rose-500/35"
              : "bg-sky-500 text-slate-950 hover:bg-sky-400"
          }`}
        >
          {isPlaying ? (
            <Square className="h-3 w-3 fill-current" aria-hidden="true" />
          ) : (
            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
          )}
          <span>{isPlaying ? "Detener" : isThirdPerson ? "Jugar RPG" : "Jugar VN"}</span>
        </button>

        {!isPlaying && (
          <button
            type="button"
            title="Probar desde la escena y posición de cámara actual sin reiniciar variables"
            onClick={onPlayFromHere}
            className="engine-tool-btn px-1.5 text-[10.5px] text-emerald-300"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">Desde aquí</span>
          </button>
        )}

        <button
          type="button"
          aria-pressed={isThirdPerson}
          title="Alternar controlador 3ª Persona (WASD + Shift + Espacio)"
          onClick={onToggleThirdPerson}
          className="engine-tool-btn px-2 text-[10.5px]"
        >
          <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden md:inline">3ª Persona</span>
        </button>

        <button
          type="button"
          aria-pressed={aiSimulationActive}
          title="Activar/pausar simulación en vivo de FSM e IA neuronal"
          onClick={onToggleAiSimulation}
          className="engine-tool-btn hidden px-2 text-[10.5px] sm:inline-flex"
        >
          <BrainCircuit className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden xl:inline">IA</span>
        </button>

        <button
          type="button"
          aria-label="Reiniciar estado de juego"
          title="Reiniciar escena, variables, misiones y FSM"
          onClick={onResetGameplay}
          className="engine-tool-btn hidden sm:inline-flex"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Right: Camera presets, Aspect, Quality, Mute, Export */}
      <div className="flex shrink-0 items-center gap-1">
        <div role="group" aria-label="Planos rápidos de cámara" className="hidden items-center gap-0.5 2xl:flex">
          {CAMERA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onApplyCameraPreset(preset.id)}
              className="engine-tool-btn px-1.5 text-[10px]"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <span role="separator" aria-orientation="vertical" className="engine-divider hidden 2xl:block" />

        <select
          className="studio-input hidden w-[64px] py-0.5 text-[10.5px] lg:block"
          aria-label="Relación de aspecto"
          title="Relación de aspecto"
          value={aspectRatio}
          onChange={(e) => onChangeAspectRatio(e.target.value as AspectRatioPreset)}
        >
          <option value="free">Libre</option>
          <option value="16:9">16:9</option>
          <option value="21:9">21:9</option>
          <option value="4:3">4:3</option>
        </select>

        <select
          className="studio-input hidden w-[68px] py-0.5 text-[10.5px] lg:block"
          aria-label="Calidad GPU"
          title="Calidad GPU"
          value={quality}
          onChange={(e) => onChangeQuality(e.target.value as QualityPreset)}
        >
          <option value="high">Alta</option>
          <option value="medium">Media</option>
          <option value="low">Baja</option>
        </select>

        <button
          type="button"
          aria-pressed={audioMuted}
          aria-label={audioMuted ? "Activar audio" : "Silenciar audio"}
          title={audioMuted ? "Activar audio (Silenciado)" : "Silenciar audio"}
          onClick={onToggleAudioMute}
          className={`engine-tool-btn ${audioMuted ? "text-rose-300" : ""}`}
        >
          {audioMuted ? (
            <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#2d3748] bg-[#1a2231] px-2 py-1 text-[10.5px] font-semibold text-sky-200 transition hover:border-sky-400/60 hover:bg-[#222d40]"
        >
          <Package className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
          <span className="hidden sm:inline">Exportar</span>
        </button>
      </div>
    </div>
  );
};
