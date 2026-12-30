import React from "react";
import { RotateCcw } from "lucide-react";
import type { CameraAxisView } from "@vrmstage/engine-core";

export interface ViewportAxisGizmoProps {
  onSnapView: (view: CameraAxisView) => void;
  onResetCamera: () => void;
}

export const ViewportAxisGizmo: React.FC<ViewportAxisGizmoProps> = ({
  onSnapView,
  onResetCamera
}) => {
  return (
    <div
      role="group"
      aria-label="Orientación de cámara 3D"
      className="absolute top-12 right-2.5 z-20 flex flex-col items-center gap-1 rounded-md border border-[#2a3242]/90 bg-[#0d1118]/82 p-1.5 text-[9px] text-slate-300 shadow-lg backdrop-blur-sm"
    >
      {/* Compact SVG 3-axis compass */}
      <svg
        viewBox="0 0 64 56"
        className="h-11 w-14 select-none"
        aria-hidden="true"
      >
        <line x1="32" y1="30" x2="54" y2="38" stroke="#fb7185" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="32" y1="30" x2="32" y2="8" stroke="#34d399" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="32" y1="30" x2="10" y2="38" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="32" cy="30" r="3" fill="#e2e8f0" />
        <text x="56" y="42" fill="#fda4af" fontSize="9" fontWeight="700" fontFamily="monospace">
          X
        </text>
        <text x="29" y="7" fill="#6ee7b7" fontSize="9" fontWeight="700" fontFamily="monospace">
          Y
        </text>
        <text x="2" y="42" fill="#7dd3fc" fontSize="9" fontWeight="700" fontFamily="monospace">
          Z
        </text>
      </svg>

      {/* Axis face snap controls */}
      <div className="grid grid-cols-3 gap-0.5 font-mono">
        <button
          type="button"
          title="Vista izquierda (-X)"
          onClick={() => onSnapView("left")}
          className="cursor-pointer rounded bg-slate-800/80 px-1.5 py-0.5 text-[8.5px] font-semibold text-rose-200 transition hover:bg-rose-500/30"
        >
          Izq
        </button>
        <button
          type="button"
          title="Vista superior (+Y)"
          onClick={() => onSnapView("top")}
          className="cursor-pointer rounded bg-slate-800/80 px-1.5 py-0.5 text-[8.5px] font-semibold text-emerald-200 transition hover:bg-emerald-500/30"
        >
          Sup
        </button>
        <button
          type="button"
          title="Vista derecha (+X)"
          onClick={() => onSnapView("right")}
          className="cursor-pointer rounded bg-slate-800/80 px-1.5 py-0.5 text-[8.5px] font-semibold text-rose-200 transition hover:bg-rose-500/30"
        >
          Der
        </button>
        <button
          type="button"
          title="Vista frontal (+Z)"
          onClick={() => onSnapView("front")}
          className="cursor-pointer rounded bg-slate-800/80 px-1.5 py-0.5 text-[8.5px] font-semibold text-sky-200 transition hover:bg-sky-500/30"
        >
          Frt
        </button>
        <button
          type="button"
          title="Vista isométrica"
          onClick={() => onSnapView("iso")}
          className="cursor-pointer rounded bg-amber-500/20 px-1.5 py-0.5 text-[8.5px] font-semibold text-amber-200 transition hover:bg-amber-500/35"
        >
          Iso
        </button>
        <button
          type="button"
          title="Vista trasera (-Z)"
          onClick={() => onSnapView("back")}
          className="cursor-pointer rounded bg-slate-800/80 px-1.5 py-0.5 text-[8.5px] font-semibold text-sky-200 transition hover:bg-sky-500/30"
        >
          Trs
        </button>
      </div>

      <button
        type="button"
        title="Restablecer cámara de escena"
        onClick={onResetCamera}
        className="flex w-full cursor-pointer items-center justify-center gap-1 rounded border border-[#2c3445] bg-[#131823] py-0.5 text-[8.5px] text-slate-300 transition hover:border-amber-400/50 hover:text-amber-200"
      >
        <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
        Reset
      </button>
    </div>
  );
};
