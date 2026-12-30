import React, { useEffect, useRef, useState } from "react";
import { Check, Search, Sparkles } from "lucide-react";
import type { AvailableUpdateInfo } from "../../platform/UpdaterService";

export interface MenuActionItem {
  id: string;
  label: string;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  danger?: boolean;
  separator?: boolean;
  onSelect?: () => void;
}

export interface EngineMenuBarProps {
  projectTitle: string;
  onTitleChange: (title: string) => void;
  lastAutosavedAt: string | null;
  appVersion: string;
  availableUpdate: AvailableUpdateInfo | null;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  hasSelection: boolean;
  canRemoveScene: boolean;
  gizmoSpace: "local" | "world";
  gizmoSnapEnabled: boolean;
  showGrid: boolean;
  showColliderHelpers: boolean;
  showHierarchy: boolean;
  showInspector: boolean;
  showBottomDock: boolean;
  showViewportStats: boolean;
  tutorialActive: boolean;
  onOpenProject: () => void;
  onSaveProject: () => void;
  onOpenTemplates: () => void;
  onOpenExport: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onAddScene: () => void;
  onDuplicateScene: () => void;
  onRemoveScene: () => void;
  onAddCharacter: () => void;
  onFocusSelected: () => void;
  onToggleGizmoSpace: () => void;
  onToggleGizmoSnap: () => void;
  onToggleGrid: () => void;
  onToggleColliders: () => void;
  onToggleHierarchy: () => void;
  onToggleInspector: () => void;
  onToggleBottomDock: () => void;
  onToggleStats: () => void;
  onResetLayout: () => void;
  onOpenPalette: () => void;
  onOpenTutorial: () => void;
  onOpenUpdates: () => void;
}

export const EngineMenuBar: React.FC<EngineMenuBarProps> = ({
  projectTitle,
  onTitleChange,
  lastAutosavedAt,
  appVersion,
  availableUpdate,
  canUndo,
  canRedo,
  undoLabel,
  redoLabel,
  hasSelection,
  canRemoveScene,
  gizmoSpace,
  gizmoSnapEnabled,
  showGrid,
  showColliderHelpers,
  showHierarchy,
  showInspector,
  showBottomDock,
  showViewportStats,
  tutorialActive,
  onOpenProject,
  onSaveProject,
  onOpenTemplates,
  onOpenExport,
  onUndo,
  onRedo,
  onDuplicateSelected,
  onDeleteSelected,
  onAddScene,
  onDuplicateScene,
  onRemoveScene,
  onAddCharacter,
  onFocusSelected,
  onToggleGizmoSpace,
  onToggleGizmoSnap,
  onToggleGrid,
  onToggleColliders,
  onToggleHierarchy,
  onToggleInspector,
  onToggleBottomDock,
  onToggleStats,
  onResetLayout,
  onOpenPalette,
  onOpenTutorial,
  onOpenUpdates
}) => {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [activeTriggerIndex, setActiveTriggerIndex] = useState(0);
  const barRef = useRef<HTMLDivElement>(null);
  const triggerRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const menus: { id: string; label: string; items: MenuActionItem[] }[] = [
    {
      id: "archivo",
      label: "Archivo",
      items: [
        { id: "open", label: "Abrir proyecto JSON...", onSelect: onOpenProject },
        { id: "save", label: "Guardar proyecto (.vrmproj.json)", onSelect: onSaveProject },
        { id: "sep1", label: "", separator: true },
        { id: "templates", label: "Plantillas de proyecto...", onSelect: onOpenTemplates },
        { id: "sep2", label: "", separator: true },
        { id: "export", label: "Exportar juego...", onSelect: onOpenExport }
      ]
    },
    {
      id: "editar",
      label: "Editar",
      items: [
        {
          id: "undo",
          label: undoLabel ? `Deshacer: ${undoLabel}` : "Deshacer",
          shortcut: "Ctrl+Z",
          disabled: !canUndo,
          onSelect: onUndo
        },
        {
          id: "redo",
          label: redoLabel ? `Rehacer: ${redoLabel}` : "Rehacer",
          shortcut: "Ctrl+Shift+Z",
          disabled: !canRedo,
          onSelect: onRedo
        },
        { id: "sep1", label: "", separator: true },
        {
          id: "dup",
          label: "Duplicar selección",
          shortcut: "Ctrl+D",
          disabled: !hasSelection,
          onSelect: onDuplicateSelected
        },
        {
          id: "del",
          label: "Eliminar selección",
          shortcut: "Supr",
          disabled: !hasSelection,
          danger: true,
          onSelect: onDeleteSelected
        }
      ]
    },
    {
      id: "escena",
      label: "Escena",
      items: [
        { id: "new-scene", label: "Nueva escena", onSelect: onAddScene },
        { id: "dup-scene", label: "Duplicar escena activa", onSelect: onDuplicateScene },
        {
          id: "del-scene",
          label: "Eliminar escena activa",
          disabled: !canRemoveScene,
          danger: true,
          onSelect: onRemoveScene
        },
        { id: "sep1", label: "", separator: true },
        { id: "add-char", label: "Añadir personaje VRM", onSelect: onAddCharacter },
        { id: "focus", label: "Enfocar seleccionado", shortcut: "F", onSelect: onFocusSelected }
      ]
    },
    {
      id: "herramientas",
      label: "Herramientas",
      items: [
        {
          id: "space",
          label: `Espacio de transformación: ${gizmoSpace === "local" ? "Local" : "Global"}`,
          shortcut: "X",
          onSelect: onToggleGizmoSpace
        },
        {
          id: "snap",
          label: "Ajuste a cuadrícula (Snap)",
          shortcut: "G",
          checked: gizmoSnapEnabled,
          onSelect: onToggleGizmoSnap
        },
        { id: "sep1", label: "", separator: true },
        {
          id: "grid",
          label: "Rejilla 3D del viewport",
          checked: showGrid,
          onSelect: onToggleGrid
        },
        {
          id: "colliders",
          label: "Colisionadores wireframe",
          checked: showColliderHelpers,
          onSelect: onToggleColliders
        },
        {
          id: "stats",
          label: "Estadísticas GPU (HUD)",
          checked: showViewportStats,
          onSelect: onToggleStats
        }
      ]
    },
    {
      id: "ventana",
      label: "Ventana",
      items: [
        {
          id: "hierarchy",
          label: "Jerarquía de escena",
          checked: showHierarchy,
          onSelect: onToggleHierarchy
        },
        {
          id: "inspector",
          label: "Inspector",
          shortcut: "Ctrl+B",
          checked: showInspector,
          onSelect: onToggleInspector
        },
        {
          id: "bottom",
          label: "Consola y recursos",
          checked: showBottomDock,
          onSelect: onToggleBottomDock
        },
        { id: "sep1", label: "", separator: true },
        { id: "reset", label: "Restablecer diseño", onSelect: onResetLayout }
      ]
    },
    {
      id: "ayuda",
      label: "Ayuda",
      items: [
        { id: "tutorial", label: "Tutorial guiado", shortcut: "F1", onSelect: onOpenTutorial },
        { id: "palette", label: "Paleta de comandos", shortcut: "Ctrl+K", onSelect: onOpenPalette },
        { id: "sep1", label: "", separator: true },
        {
          id: "updates",
          label: availableUpdate?.available
            ? `Actualizar a v${availableUpdate.version}`
            : "Buscar actualizaciones...",
          onSelect: onOpenUpdates
        }
      ]
    }
  ];

  useEffect(() => {
    if (!openMenuId) return;
    const onPointerDown = (e: PointerEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenuId(null);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenuId]);

  const moveTrigger = (fromIndex: number, delta: number) => {
    const nextIndex = (fromIndex + delta + menus.length) % menus.length;
    setActiveTriggerIndex(nextIndex);
    setOpenMenuId(menus[nextIndex].id);
    triggerRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      ref={barRef}
      data-tutorial-anchor="menubar"
      className={`flex h-7 shrink-0 items-center justify-between gap-2 border-b border-[#222836] bg-[#0b0e14] px-2 text-[11px] text-slate-300 ${
        tutorialActive ? "tutorial-anchor-active" : ""
      }`}
    >
      {/* Left: Brand + Application Menu Bar */}
      <div className="flex min-w-0 items-center gap-1">
        <div className="mr-1.5 flex shrink-0 items-center gap-1.5 px-1 text-sky-300">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="font-bold tracking-wide text-slate-100">VRMStage</span>
          <span className="hidden rounded bg-slate-800/90 px-1 py-px font-mono text-[9px] text-slate-400 sm:inline">
            ENGINE
          </span>
        </div>

        <div role="menubar" aria-label="Menú del motor VRMStage" className="flex items-center">
          {menus.map((menu, index) => {
            const isOpen = openMenuId === menu.id;
            return (
              <div key={menu.id} className="relative">
                <button
                  ref={(el) => {
                    triggerRefs.current[index] = el;
                  }}
                  type="button"
                  role="menuitem"
                  aria-haspopup="menu"
                  aria-expanded={isOpen}
                  tabIndex={activeTriggerIndex === index ? 0 : -1}
                  onClick={() => {
                    setActiveTriggerIndex(index);
                    setOpenMenuId((prev) => (prev === menu.id ? null : menu.id));
                  }}
                  onPointerEnter={() => {
                    if (openMenuId && openMenuId !== menu.id) {
                      setActiveTriggerIndex(index);
                      setOpenMenuId(menu.id);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowRight") {
                      e.preventDefault();
                      moveTrigger(index, 1);
                    } else if (e.key === "ArrowLeft") {
                      e.preventDefault();
                      moveTrigger(index, -1);
                    } else if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setActiveTriggerIndex(index);
                      setOpenMenuId(menu.id);
                    }
                  }}
                  className={`cursor-pointer px-2 py-0.5 text-[11px] font-medium transition focus-visible:outline-1 focus-visible:outline-sky-400 ${
                    isOpen
                      ? "bg-slate-800 text-sky-200"
                      : "text-slate-300 hover:bg-slate-800/70 hover:text-slate-100"
                  }`}
                >
                  {menu.label}
                </button>

                {isOpen && (
                  <div
                    role="menu"
                    aria-label={menu.label}
                    className="absolute top-full left-0 z-50 mt-0.5 min-w-56 rounded-md border border-[#2f384a] bg-[#141923] py-1 shadow-2xl"
                  >
                    {menu.items.map((item) => {
                      if (item.separator) {
                        return (
                          <hr
                            key={item.id}
                            className="my-1 border-0 border-t border-[#252c3a]"
                          />
                        );
                      }
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role={item.checked !== undefined ? "menuitemcheckbox" : "menuitem"}
                          aria-checked={item.checked}
                          disabled={item.disabled}
                          onClick={() => {
                            if (item.disabled) return;
                            item.onSelect?.();
                            setOpenMenuId(null);
                          }}
                          className={`flex w-full cursor-pointer items-center justify-between gap-4 px-2.5 py-1.5 text-left text-[11px] transition disabled:cursor-not-allowed disabled:opacity-40 ${
                            item.danger
                              ? "text-rose-300 hover:bg-rose-500/15"
                              : "text-slate-200 hover:bg-sky-500/20 hover:text-sky-100"
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center text-sky-400">
                              {item.checked ? <Check className="h-3 w-3" /> : null}
                            </span>
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.shortcut && (
                            <span className="shrink-0 font-mono text-[9.5px] text-slate-400">
                              {item.shortcut}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Project title, autosave, version, Command Palette */}
      <div className="flex shrink-0 items-center gap-1.5">
        <input
          value={projectTitle}
          onChange={(e) => onTitleChange(e.target.value)}
          aria-label="Título del proyecto"
          title="Título del proyecto"
          className="hidden w-36 rounded bg-transparent px-1.5 py-0.5 text-[11px] font-medium text-slate-200 outline-none hover:bg-slate-800/70 focus:bg-slate-800 md:block xl:w-44"
        />

        {lastAutosavedAt && (
          <span
            className="hidden font-mono text-[9.5px] text-slate-500 xl:inline"
            title="Último autoguardado local en el editor"
          >
            Guardado {new Date(lastAutosavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
        )}

        <button
          type="button"
          onClick={onOpenUpdates}
          title={
            availableUpdate?.available
              ? `Actualización disponible: v${availableUpdate.version}`
              : "Buscar actualizaciones del motor"
          }
          className={`cursor-pointer rounded px-1.5 py-0.5 font-mono text-[9.5px] transition ${
            availableUpdate?.available
              ? "bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/50"
              : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          }`}
        >
          {availableUpdate?.available ? `↑ v${availableUpdate.version}` : `v${appVersion}`}
        </button>

        <button
          type="button"
          onClick={onOpenPalette}
          title="Abrir Paleta de Comandos (Ctrl+K)"
          className="flex cursor-pointer items-center gap-1 rounded border border-[#2a3140] bg-[#141923] px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-sky-500/50 hover:text-sky-200"
        >
          <Search className="h-3 w-3 text-sky-400" aria-hidden="true" />
          <span className="hidden sm:inline">Comandos</span>
          <kbd className="font-mono text-[9px] text-slate-400">Ctrl+K</kbd>
        </button>
      </div>
    </div>
  );
};
