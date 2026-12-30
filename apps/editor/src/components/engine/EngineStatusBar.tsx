import React from "react";
import { HelpCircle } from "lucide-react";
import type { EditorGizmoMode, EditorGizmoSpace } from "../../store/useProjectStore";

export interface EngineStatusBarProps {
  isPlaying: boolean;
  isThirdPerson: boolean;
  sceneName: string;
  selectionLabel: string;
  gizmoMode: EditorGizmoMode;
  gizmoSpace: EditorGizmoSpace;
  gizmoSnapEnabled: boolean;
  fps: number;
  errorCount: number;
  onOpenConsole: () => void;
  onOpenTutorial: () => void;
}

const GIZMO_LABELS: Record<EditorGizmoMode, string> = {
  off: "Seleccionar",
  translate: "Mover",
  rotate: "Rotar",
  scale: "Escalar"
};

export const EngineStatusBar: React.FC<EngineStatusBarProps> = ({
  isPlaying,
  isThirdPerson,
  sceneName,
  selectionLabel,
  gizmoMode,
  gizmoSpace,
  gizmoSnapEnabled,
  fps,
  errorCount,
  onOpenConsole,
  onOpenTutorial
}) => {
  const modeBadge = isPlaying
    ? { label: "JUGANDO VN", cls: "bg-sky-500/20 text-sky-300" }
    : isThirdPerson
      ? { label: "3ª PERSONA", cls: "bg-emerald-500/20 text-emerald-300" }
      : { label: "EDITANDO", cls: "bg-slate-800 text-slate-300" };

  return (
    <footer className="flex h-6 shrink-0 items-center justify-between gap-2 border-t border-[#222836] bg-[#0b0e14] px-2.5 text-[10px] text-slate-400">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className={`rounded px-1.5 py-px font-mono text-[9px] font-semibold ${modeBadge.cls}`}>
          {modeBadge.label}
        </span>
        <span className="truncate">
          Escena: <strong className="font-medium text-slate-200">{sceneName}</strong>
        </span>
        <span className="hidden truncate sm:inline">
          Selección: <strong className="font-medium text-slate-200">{selectionLabel}</strong>
        </span>
        <span className="hidden font-mono text-slate-500 lg:inline">
          {GIZMO_LABELS[gizmoMode]} · {gizmoSpace === "local" ? "Local" : "Global"}
          {gizmoSnapEnabled ? " · Snap" : ""}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        {errorCount > 0 && (
          <button
            type="button"
            onClick={onOpenConsole}
            className="cursor-pointer rounded bg-rose-500/20 px-1.5 py-px font-mono text-[9.5px] font-semibold text-rose-300 hover:bg-rose-500/30"
          >
            {errorCount} error{errorCount > 1 ? "es" : ""}
          </button>
        )}
        <span className="font-mono text-emerald-400 tabular-nums">{fps} FPS</span>
        <button
          type="button"
          onClick={onOpenTutorial}
          className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-px text-slate-300 hover:bg-slate-800 hover:text-sky-200"
        >
          <HelpCircle className="h-3 w-3 text-sky-400" aria-hidden="true" />
          <span>Tutorial (F1)</span>
        </button>
      </div>
    </footer>
  );
};
