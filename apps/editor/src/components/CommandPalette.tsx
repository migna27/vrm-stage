import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Archive,
  Box,
  BrainCircuit,
  Camera,
  Command,
  Crosshair,
  Gamepad2,
  Globe,
  Grid3x3,
  HelpCircle,
  LayoutTemplate,
  Magnet,
  Package,
  Palette,
  PanelLeft,
  Play,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Sun,
  Terminal,
  Undo2,
  Volume2
} from "lucide-react";
import {
  createProjectFromTemplate,
  PROJECT_TEMPLATES,
  type LightingPresetId,
  type StagePresetId
} from "@vrmstage/project-schema";
import { useProjectStore } from "../store/useProjectStore";
import { useEngine } from "../context/EngineContext";
import { STUDIO_PANEL_REGISTRY } from "../patterns/PanelRegistry";
import { PlatformBridge } from "../platform/PlatformBridge";

export interface PaletteCommand {
  id: string;
  category: "Navegación" | "Cámara" | "Escena e Iluminación" | "Edición y Proyecto" | "Simulación" | "Sistema";
  label: string;
  hint?: string;
  icon: React.ReactNode;
  disabled?: boolean;
  run: () => void;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onOpenExport: () => void;
  onOpenGameSettings?: () => void;
  onExportPortableArchive?: () => void;
  onOpenTemplates?: () => void;
  onOpenUpdates?: () => void;
  onOpenTutorial?: () => void;
  onResetLayout?: () => void;
  onToggleHierarchy?: () => void;
  onToggleInspector?: () => void;
  onToggleBottomDock?: () => void;
  onToggleStats?: () => void;
  onToggleGrid?: () => void;
  extraCommands?: PaletteCommand[];
}

const LIGHTING_ITEMS: { id: LightingPresetId; label: string }[] = [
  { id: "sunny_day", label: "Día Soleado" },
  { id: "anime_sunset", label: "Atardecer Anime" },
  { id: "neon_night", label: "Noche Neón" },
  { id: "studio", label: "Estudio VRM" },
  { id: "dramatic", label: "Dramático" }
];

const STAGE_ITEMS: { id: StagePresetId; label: string }[] = [
  { id: "cyber_plaza", label: "Plaza Cyber" },
  { id: "shrine_garden", label: "Jardín Torii" },
  { id: "studio_cyclorama", label: "Estudio Foto" },
  { id: "minimal_grid", label: "Grilla Mínima" }
];

export const CommandPalette: React.FC<Props> = ({
  open,
  onClose,
  onOpenExport,
  onOpenGameSettings,
  onExportPortableArchive,
  onOpenTemplates,
  onOpenUpdates,
  onOpenTutorial,
  onResetLayout,
  onToggleHierarchy,
  onToggleInspector,
  onToggleBottomDock,
  onToggleStats,
  onToggleGrid,
  extraCommands = []
}) => {
  const {
    project,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
    isPlaying,
    aiSimulationActive,
    sidebarCollapsed,
    gizmoSpace,
    gizmoSnapEnabled,
    setActiveTab,
    setStatusMessage,
    loadProject,
    undo,
    redo,
    toggleSidebar,
    setGizmoMode,
    toggleGizmoSpace,
    toggleGizmoSnap,
    applyLightingPreset,
    updateActiveScene,
    setActiveScene,
    addScene,
    addSceneProp,
    duplicateActiveScene
  } = useProjectStore();
  const {
    togglePlay,
    toggleThirdPerson,
    toggleAiSimulation,
    applyQuickCamera,
    focusSelected,
    syncResetCamera,
    audioMuted,
    toggleAudioMute,
    showColliderHelpers,
    setShowColliderHelpers,
    showGrid,
    setShowGrid
  } = useEngine();

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const commands = useMemo<PaletteCommand[]>(() => {
    const navCmds: PaletteCommand[] = STUDIO_PANEL_REGISTRY.map((panel) => ({
      id: `nav:${panel.id}`,
      category: "Navegación",
      label: `Ir a ${panel.label}`,
      hint: panel.shortcut,
      icon: panel.icon,
      run: () => setActiveTab(panel.id)
    }));

    const cameraCmds: PaletteCommand[] = [
      { id: "cam:focus", category: "Cámara", label: "Cámara: Enfocar objeto seleccionado", hint: "F", icon: <Crosshair className="h-3.5 w-3.5 text-sky-400" />, run: focusSelected },
      { id: "cam:closeup", category: "Cámara", label: "Cámara: Primer Plano (Rostro)", icon: <Camera className="h-3.5 w-3.5" />, run: () => applyQuickCamera("closeup") },
      { id: "cam:medium", category: "Cámara", label: "Cámara: Plano Medio", icon: <Camera className="h-3.5 w-3.5" />, run: () => applyQuickCamera("medium") },
      { id: "cam:wide", category: "Cámara", label: "Cámara: Plano General", icon: <Camera className="h-3.5 w-3.5" />, run: () => applyQuickCamera("wide") },
      { id: "cam:over_shoulder", category: "Cámara", label: "Cámara: Sobre el Hombro", icon: <Camera className="h-3.5 w-3.5" />, run: () => applyQuickCamera("over_shoulder") }
    ];

    const sceneCmds: PaletteCommand[] = [
      {
        id: "scene:add_prop",
        category: "Escena e Iluminación",
        label: "Escena: Añadir objeto / prop 3D",
        icon: <Package className="h-3.5 w-3.5 text-violet-400" />,
        run: () => {
          addSceneProp({ builtinProp: "chest" });
          setActiveTab("lighting");
        }
      },
      {
        id: "scene:new",
        category: "Escena e Iluminación",
        label: "Escena: Nueva escena",
        icon: <LayoutTemplate className="h-3.5 w-3.5 text-sky-400" />,
        run: () => addScene()
      },
      {
        id: "scene:dup",
        category: "Escena e Iluminación",
        label: "Escena: Duplicar escena activa",
        icon: <LayoutTemplate className="h-3.5 w-3.5 text-indigo-400" />,
        run: duplicateActiveScene
      },
      ...project.scenes.map((sc) => ({
        id: `scene:switch:${sc.id}`,
        category: "Escena e Iluminación" as const,
        label: `Cambiar a escena: ${sc.name}`,
        icon: <Sparkles className="h-3.5 w-3.5 text-emerald-300" />,
        run: () => {
          setActiveScene(sc.id);
          syncResetCamera({ ...project, activeSceneId: sc.id });
        }
      })),
      ...LIGHTING_ITEMS.map((l) => ({
        id: `light:${l.id}`,
        category: "Escena e Iluminación" as const,
        label: `Iluminación: ${l.label}`,
        icon: <Sun className="h-3.5 w-3.5 text-amber-300" />,
        run: () => applyLightingPreset(l.id)
      })),
      ...STAGE_ITEMS.map((st) => ({
        id: `stage:${st.id}`,
        category: "Escena e Iluminación" as const,
        label: `Escenario Base: ${st.label}`,
        icon: <Sparkles className="h-3.5 w-3.5 text-indigo-300" />,
        run: () => updateActiveScene((s) => ({ ...s, stagePreset: st.id }))
      }))
    ];

    const templateCmds: PaletteCommand[] = [
      ...(onOpenTemplates
        ? [
            {
              id: "tpl:open",
              category: "Edición y Proyecto" as const,
              label: "Abrir selector de Plantillas de Proyecto",
              icon: <LayoutTemplate className="h-3.5 w-3.5 text-sky-400" />,
              run: onOpenTemplates
            }
          ]
        : []),
      ...PROJECT_TEMPLATES.map((tpl) => ({
        id: `tpl:${tpl.id}`,
        category: "Edición y Proyecto" as const,
        label: `Plantilla: ${tpl.name}`,
        icon: <LayoutTemplate className="h-3.5 w-3.5 text-indigo-300" />,
        run: () => {
          const next = createProjectFromTemplate(tpl.id);
          loadProject(next);
          syncResetCamera(next);
          setStatusMessage(`Plantilla cargada: ${tpl.name}`);
        }
      }))
    ];

    const editCmds: PaletteCommand[] = [
      {
        id: "gizmo:translate",
        category: "Edición y Proyecto",
        label: "Gizmo 3D: Mover (Translate)",
        hint: "W",
        icon: <Sparkles className="h-3.5 w-3.5 text-sky-400" />,
        run: () => setGizmoMode("translate")
      },
      {
        id: "gizmo:rotate",
        category: "Edición y Proyecto",
        label: "Gizmo 3D: Rotar (Rotate)",
        hint: "E",
        icon: <Sparkles className="h-3.5 w-3.5 text-indigo-400" />,
        run: () => setGizmoMode("rotate")
      },
      {
        id: "gizmo:scale",
        category: "Edición y Proyecto",
        label: "Gizmo 3D: Escalar (Scale)",
        hint: "R",
        icon: <Sparkles className="h-3.5 w-3.5 text-emerald-400" />,
        run: () => setGizmoMode("scale")
      },
      {
        id: "gizmo:off",
        category: "Edición y Proyecto",
        label: "Gizmo 3D: Seleccionar / Ocultar",
        hint: "Q / Esc",
        icon: <Sparkles className="h-3.5 w-3.5 text-slate-400" />,
        run: () => setGizmoMode("off")
      },
      {
        id: "gizmo:space",
        category: "Edición y Proyecto",
        label: `Gizmo 3D: Cambiar espacio (${gizmoSpace === "local" ? "Local → Global" : "Global → Local"})`,
        hint: "X",
        icon: <Globe className="h-3.5 w-3.5 text-amber-300" />,
        run: toggleGizmoSpace
      },
      {
        id: "gizmo:snap",
        category: "Edición y Proyecto",
        label: gizmoSnapEnabled ? "Gizmo 3D: Desactivar Snap" : "Gizmo 3D: Activar Snap",
        hint: "G",
        icon: <Magnet className="h-3.5 w-3.5 text-sky-300" />,
        run: toggleGizmoSnap
      },
      {
        id: "vp:grid",
        category: "Edición y Proyecto",
        label: showGrid ? "Viewport: Ocultar rejilla 3D" : "Viewport: Mostrar rejilla 3D",
        icon: <Grid3x3 className="h-3.5 w-3.5 text-sky-400" />,
        run: () => (onToggleGrid ? onToggleGrid() : setShowGrid(!showGrid))
      },
      {
        id: "vp:colliders",
        category: "Edición y Proyecto",
        label: showColliderHelpers
          ? "Viewport: Ocultar colisionadores"
          : "Viewport: Mostrar colisionadores",
        icon: <Box className="h-3.5 w-3.5 text-cyan-400" />,
        run: () => setShowColliderHelpers(!showColliderHelpers)
      },
      ...(onToggleStats
        ? [
            {
              id: "vp:stats",
              category: "Edición y Proyecto" as const,
              label: "Viewport: Alternar estadísticas GPU",
              icon: <Activity className="h-3.5 w-3.5 text-emerald-400" />,
              run: onToggleStats
            }
          ]
        : []),
      {
        id: "edit:undo",
        category: "Edición y Proyecto",
        label: undoLabel ? `Deshacer: ${undoLabel}` : "Deshacer",
        hint: "Ctrl+Z",
        disabled: !canUndo,
        icon: <Undo2 className="h-3.5 w-3.5" />,
        run: undo
      },
      {
        id: "edit:redo",
        category: "Edición y Proyecto",
        label: redoLabel ? `Rehacer: ${redoLabel}` : "Rehacer",
        hint: "Ctrl+Shift+Z",
        disabled: !canRedo,
        icon: <Redo2 className="h-3.5 w-3.5" />,
        run: redo
      },
      ...(onToggleHierarchy
        ? [
            {
              id: "ui:hierarchy",
              category: "Edición y Proyecto" as const,
              label: "Ventana: Alternar Jerarquía de escena",
              icon: <PanelLeft className="h-3.5 w-3.5 text-sky-300" />,
              run: onToggleHierarchy
            }
          ]
        : []),
      {
        id: "ui:inspector",
        category: "Edición y Proyecto",
        label: onToggleInspector
          ? "Ventana: Alternar Inspector"
          : sidebarCollapsed
            ? "Mostrar panel lateral"
            : "Ocultar panel lateral",
        hint: "Ctrl+B",
        icon: <PanelLeft className="h-3.5 w-3.5" />,
        run: () => (onToggleInspector ? onToggleInspector() : toggleSidebar())
      },
      ...(onToggleBottomDock
        ? [
            {
              id: "ui:bottom",
              category: "Edición y Proyecto" as const,
              label: "Ventana: Alternar Consola y Recursos",
              icon: <Terminal className="h-3.5 w-3.5 text-slate-300" />,
              run: onToggleBottomDock
            }
          ]
        : []),
      ...(onResetLayout
        ? [
            {
              id: "ui:reset",
              category: "Edición y Proyecto" as const,
              label: "Ventana: Restablecer diseño del motor",
              icon: <RotateCcw className="h-3.5 w-3.5 text-amber-300" />,
              run: onResetLayout
            }
          ]
        : []),
      {
        id: "proj:save",
        category: "Edición y Proyecto",
        label: "Guardar proyecto (.vrmproj.json)",
        icon: <Save className="h-3.5 w-3.5" />,
        run: () => {
          void PlatformBridge.saveProjectJson(project).then((saved) =>
            setStatusMessage(`Proyecto guardado: ${saved}`)
          );
        }
      },
      ...(onOpenGameSettings
        ? [
            {
              id: "proj:game_settings",
              category: "Edición y Proyecto" as const,
              label: "Ajustes del juego, portada y tema UI",
              icon: <Palette className="h-3.5 w-3.5 text-amber-300" />,
              run: onOpenGameSettings
            }
          ]
        : []),
      ...(onExportPortableArchive
        ? [
            {
              id: "proj:export_archive",
              category: "Edición y Proyecto" as const,
              label: "Exportar respaldo portable (.vrmstage.zip)",
              icon: <Archive className="h-3.5 w-3.5 text-emerald-300" />,
              run: onExportPortableArchive
            }
          ]
        : []),
      {
        id: "proj:export",
        category: "Edición y Proyecto",
        label: "Exportar juego jugable",
        icon: <Package className="h-3.5 w-3.5 text-sky-400" />,
        run: onOpenExport
      }
    ];

    const simCmds: PaletteCommand[] = [
      {
        id: "sim:play",
        category: "Simulación",
        label: isPlaying ? "Detener Novela Visual" : "Jugar Novela Visual (Playtest)",
        icon: <Play className="h-3.5 w-3.5 text-sky-400" />,
        run: togglePlay
      },
      {
        id: "sim:3p",
        category: "Simulación",
        label: "Alternar modo 3ª Persona (WASD)",
        icon: <Gamepad2 className="h-3.5 w-3.5 text-emerald-400" />,
        run: toggleThirdPerson
      },
      {
        id: "sim:ai",
        category: "Simulación",
        label: aiSimulationActive ? "Pausar simulación IA / FSM" : "Activar simulación IA / FSM en vivo",
        icon: <BrainCircuit className="h-3.5 w-3.5 text-fuchsia-400" />,
        run: toggleAiSimulation
      },
      {
        id: "sim:audio_mute",
        category: "Simulación",
        label: audioMuted ? "Audio: Activar sonido (Quitar silencio)" : "Audio: Silenciar motor",
        icon: <Volume2 className={`h-3.5 w-3.5 ${audioMuted ? "text-rose-400" : "text-cyan-400"}`} />,
        run: toggleAudioMute
      }
    ];

    const sysCmds: PaletteCommand[] = [
      ...(onOpenTutorial
        ? [
            {
              id: "sys:tutorial",
              category: "Sistema" as const,
              label: "Ayuda: Abrir tutorial guiado",
              hint: "F1",
              icon: <HelpCircle className="h-3.5 w-3.5 text-sky-400" />,
              run: onOpenTutorial
            }
          ]
        : []),
      ...(onOpenUpdates
        ? [
            {
              id: "sys:updates",
              category: "Sistema" as const,
              label: "Sistema: Buscar actualizaciones del motor",
              icon: <RefreshCw className="h-3.5 w-3.5 text-sky-400" />,
              run: onOpenUpdates
            }
          ]
        : [])
    ];

    return [
      ...extraCommands,
      ...navCmds,
      ...cameraCmds,
      ...sceneCmds,
      ...templateCmds,
      ...editCmds,
      ...simCmds,
      ...sysCmds
    ];
  }, [
    addScene,
    addSceneProp,
    aiSimulationActive,
    applyLightingPreset,
    applyQuickCamera,
    audioMuted,
    canRedo,
    canUndo,
    duplicateActiveScene,
    extraCommands,
    focusSelected,
    gizmoSnapEnabled,
    gizmoSpace,
    isPlaying,
    loadProject,
    onExportPortableArchive,
    onOpenExport,
    onOpenGameSettings,
    onOpenTemplates,
    onOpenTutorial,
    onOpenUpdates,
    onResetLayout,
    onToggleBottomDock,
    onToggleGrid,
    onToggleHierarchy,
    onToggleInspector,
    onToggleStats,
    project,
    redo,
    redoLabel,
    setActiveScene,
    setActiveTab,
    setGizmoMode,
    setShowColliderHelpers,
    setShowGrid,
    setStatusMessage,
    showColliderHelpers,
    showGrid,
    sidebarCollapsed,
    syncResetCamera,
    toggleAiSimulation,
    toggleAudioMute,
    toggleGizmoSnap,
    toggleGizmoSpace,
    togglePlay,
    toggleSidebar,
    toggleThirdPerson,
    undo,
    undoLabel,
    updateActiveScene
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) => c.label.toLowerCase().includes(q) || c.category.toLowerCase().includes(q)
    );
  }, [commands, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex((idx) => Math.min(idx, Math.max(0, filtered.length - 1)));
  }, [filtered.length]);

  if (!open) return null;

  const execute = (cmd: PaletteCommand | undefined) => {
    if (!cmd || cmd.disabled) return;
    cmd.run();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/75 pt-20 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActiveIndex((i) => Math.max(0, i - 1));
          } else if (e.key === "Enter") {
            e.preventDefault();
            execute(filtered[activeIndex]);
          }
        }}
      >
        <div className="flex items-center gap-2 border-b border-slate-800 px-3.5 py-2.5">
          <Search className="h-4 w-4 text-sky-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Buscar comando, panel, preset o acción..."
            className="flex-1 bg-transparent text-sm text-slate-100 placeholder-slate-500 outline-none"
          />
          <kbd className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            Esc
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500">
              No se encontraron comandos para &quot;{query}&quot;.
            </div>
          ) : (
            filtered.map((cmd, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={cmd.id}
                  type="button"
                  disabled={cmd.disabled}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => execute(cmd)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs transition ${
                    cmd.disabled
                      ? "cursor-not-allowed opacity-40"
                      : selected
                        ? "bg-sky-500/20 text-sky-100"
                        : "text-slate-300 hover:bg-slate-800/70"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="shrink-0 text-slate-400">{cmd.icon}</span>
                    <div className="min-w-0">
                      <div className="truncate font-medium">{cmd.label}</div>
                      <div className="text-[10px] text-slate-500">{cmd.category}</div>
                    </div>
                  </div>
                  {cmd.hint && (
                    <kbd className="shrink-0 rounded border border-slate-700/80 bg-slate-950/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                      {cmd.hint}
                    </kbd>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/60 px-3.5 py-1.5 text-[10px] text-slate-500">
          <span className="flex items-center gap-1">
            <Command className="h-3 w-3" /> Paleta de Comandos VRMStage
          </span>
          <span>↑↓ navegar · Enter ejecutar · Esc cerrar</span>
        </div>
      </div>
    </div>
  );
};
