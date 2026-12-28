import React from "react";
import { Check, LayoutTemplate, X } from "lucide-react";
import {
  createProjectFromTemplate,
  PROJECT_TEMPLATES,
  type ProjectTemplateId
} from "@vrmstage/project-schema";
import { useProjectStore } from "../store/useProjectStore";
import { useEngine } from "../context/EngineContext";
import { StudioBadge, StudioCard } from "./ui/StudioPrimitives";

interface Props {
  open: boolean;
  onClose: () => void;
}

const ACCENT_RING: Record<"sky" | "emerald" | "indigo" | "fuchsia", string> = {
  sky: "hover:border-sky-400/70",
  emerald: "hover:border-emerald-400/70",
  indigo: "hover:border-indigo-400/70",
  fuchsia: "hover:border-fuchsia-400/70"
};

export const TemplatePickerModal: React.FC<Props> = ({ open, onClose }) => {
  const { loadProject, setStatusMessage, setActiveTab } = useProjectStore();
  const { syncResetCamera } = useEngine();

  if (!open) return null;

  const handleSelect = (id: ProjectTemplateId, name: string) => {
    const nextProject = createProjectFromTemplate(id);
    loadProject(nextProject);
    syncResetCamera(nextProject);
    setActiveTab("character");
    setStatusMessage(`Plantilla cargada: ${name}`);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <LayoutTemplate className="h-4 w-4 text-sky-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-100">Plantillas de Proyecto por Género</h2>
              <p className="text-[11px] text-slate-400">
                Arranca en 1 clic con iluminación, escenario, FSM/IA y cinemáticas preconfiguradas.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
          {PROJECT_TEMPLATES.map((tpl) => (
            <StudioCard
              key={tpl.id}
              variant={tpl.accent}
              className={`flex flex-col justify-between transition ${ACCENT_RING[tpl.accent]}`}
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-100">{tpl.name}</div>
                    <div className="text-[10px] text-slate-400">{tpl.tagline}</div>
                  </div>
                  <StudioBadge tone={tpl.accent}>1 Clic</StudioBadge>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-300">{tpl.description}</p>
                <div className="flex flex-wrap gap-1 pt-1">
                  {tpl.highlights.map((h) => (
                    <span
                      key={h}
                      className="inline-flex items-center gap-1 rounded bg-slate-950/70 px-1.5 py-0.5 text-[10px] text-slate-300"
                    >
                      <Check className="h-2.5 w-2.5 text-emerald-400" /> {h}
                    </span>
                  ))}
                </div>
              </div>

              <button
                type="button"
                className="studio-btn-primary mt-3 w-full justify-center py-1.5 text-[11px]"
                onClick={() => handleSelect(tpl.id, tpl.name)}
              >
                Usar Plantilla
              </button>
            </StudioCard>
          ))}
        </div>
      </div>
    </div>
  );
};
