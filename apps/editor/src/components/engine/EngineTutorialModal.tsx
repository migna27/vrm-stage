import React, { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Lightbulb,
  X
} from "lucide-react";
import type { ProjectGenre } from "@vrmstage/project-schema";
import {
  getNextTutorialStepIndex,
  getTutorialStepsForGenre,
  type TutorialAnchorId
} from "../../onboarding/tutorialSteps";

export interface EngineTutorialModalProps {
  open: boolean;
  genre?: ProjectGenre;
  initialCompleted: boolean;
  onClose: (dontShowAgain: boolean) => void;
  onActiveAnchorChange: (anchor: TutorialAnchorId | null) => void;
}

export const EngineTutorialModal: React.FC<EngineTutorialModalProps> = ({
  open,
  genre,
  initialCompleted,
  onClose,
  onActiveAnchorChange
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState(initialCompleted);

  const steps = getTutorialStepsForGenre(genre);
  const step = steps[stepIndex] ?? steps[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;
  const progressPct = ((stepIndex + 1) / steps.length) * 100;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setStepIndex(0);
      setDontShowAgain(initialCompleted);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      if (dialog.open) {
        dialog.close();
      }
      onActiveAnchorChange(null);
    }
  }, [initialCompleted, onActiveAnchorChange, open]);

  useEffect(() => {
    if (!open) return;
    onActiveAnchorChange(step.targetAnchor);
  }, [onActiveAnchorChange, open, step.targetAnchor]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="engine-tutorial-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose(dontShowAgain);
      }}
      className="m-auto w-[min(560px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[#313745] bg-[#13161e] p-0 text-slate-100 shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[#252a35] bg-[#181c25] px-5 py-4">
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-2 text-[10.5px] font-semibold tracking-wider text-amber-300 uppercase">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Tutorial rápido · Paso {stepIndex + 1} de {steps.length}
            </span>
          </div>
          <h1 id="engine-tutorial-title" className="text-base font-bold text-slate-50">
            {step.title}
          </h1>
          <p className="text-xs text-slate-400">{step.subtitle}</p>
        </div>

        <button
          type="button"
          aria-label="Cerrar tutorial"
          onClick={() => onClose(dontShowAgain)}
          className="cursor-pointer rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Progress bar */}
      <div className="h-1 w-full bg-[#0c0e13]">
        <div
          className="h-full bg-amber-400 transition-all duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Body */}
      <div className="space-y-4 px-5 py-4">
        <p className="text-sm leading-relaxed text-slate-200">{step.description}</p>

        <div className="flex items-start gap-2.5 rounded-lg border border-amber-400/25 bg-amber-950/15 px-3 py-2.5 text-xs text-amber-100">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <span>{step.tip}</span>
        </div>

        {step.shortcuts && step.shortcuts.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {step.shortcuts.map((sc) => (
              <kbd
                key={sc}
                className="rounded border border-[#2d3442] bg-[#0c0e13] px-2 py-1 font-mono text-[10.5px] text-slate-200"
              >
                {sc}
              </kbd>
            ))}
          </div>
        )}

        {/* Step dots */}
        <div className="flex items-center justify-center gap-1.5 pt-1">
          {steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              aria-label={`Ir al paso ${idx + 1}: ${s.title}`}
              aria-current={idx === stepIndex ? "step" : undefined}
              onClick={() => setStepIndex(idx)}
              className={`h-2 cursor-pointer rounded-full transition-all ${
                idx === stepIndex
                  ? "w-6 bg-amber-400"
                  : "w-2 bg-slate-700 hover:bg-slate-500"
              }`}
            />
          ))}
        </div>
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#252a35] bg-[#0f1219] px-5 py-3">
        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-400 hover:text-slate-200">
          <input
            type="checkbox"
            checked={dontShowAgain}
            onChange={(e) => setDontShowAgain(e.target.checked)}
            className="cursor-pointer accent-amber-400"
          />
          <span>No volver a mostrar al iniciar</span>
        </label>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => setStepIndex((i) => getNextTutorialStepIndex(i, -1, steps.length))}
            className="studio-btn py-1.5 text-xs"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Anterior
          </button>

          {isLast ? (
            <button
              type="button"
              autoFocus
              onClick={() => onClose(true)}
              className="engine-btn-accent py-1.5 text-xs"
            >
              Empezar a crear
            </button>
          ) : (
            <button
              type="button"
              autoFocus
              onClick={() => setStepIndex((i) => getNextTutorialStepIndex(i, 1, steps.length))}
              className="engine-btn-accent py-1.5 text-xs"
            >
              Siguiente
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
};
