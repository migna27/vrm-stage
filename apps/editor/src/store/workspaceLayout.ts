export type BottomDockTab = "console" | "timeline" | "assets" | "shortcuts";

export interface WorkspaceLayoutState {
  showHierarchy: boolean;
  showInspector: boolean;
  showBottomDock: boolean;
  bottomTab: BottomDockTab;
  hierarchyWidth: number;
  inspectorWidth: number;
  bottomHeight: number;
  showViewportStats: boolean;
  showGrid: boolean;
}

export const WORKSPACE_LAYOUT_STORAGE_KEY = "vrmstage.editor.layout.v1";

export const DEFAULT_WORKSPACE_LAYOUT: WorkspaceLayoutState = {
  showHierarchy: true,
  showInspector: true,
  showBottomDock: true,
  bottomTab: "console",
  hierarchyWidth: 256,
  inspectorWidth: 360,
  bottomHeight: 196,
  showViewportStats: true,
  showGrid: false
};

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

const VALID_BOTTOM_TABS: ReadonlySet<BottomDockTab> = new Set([
  "console",
  "timeline",
  "assets",
  "shortcuts"
]);

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function clampLayout(
  input: Partial<WorkspaceLayoutState> | null | undefined
): WorkspaceLayoutState {
  if (!input || typeof input !== "object") {
    return { ...DEFAULT_WORKSPACE_LAYOUT };
  }
  const bottomTab =
    typeof input.bottomTab === "string" &&
    VALID_BOTTOM_TABS.has(input.bottomTab as BottomDockTab)
      ? (input.bottomTab as BottomDockTab)
      : DEFAULT_WORKSPACE_LAYOUT.bottomTab;

  return {
    showHierarchy:
      typeof input.showHierarchy === "boolean"
        ? input.showHierarchy
        : DEFAULT_WORKSPACE_LAYOUT.showHierarchy,
    showInspector:
      typeof input.showInspector === "boolean"
        ? input.showInspector
        : DEFAULT_WORKSPACE_LAYOUT.showInspector,
    showBottomDock:
      typeof input.showBottomDock === "boolean"
        ? input.showBottomDock
        : DEFAULT_WORKSPACE_LAYOUT.showBottomDock,
    bottomTab,
    hierarchyWidth: clampNumber(
      input.hierarchyWidth,
      DEFAULT_WORKSPACE_LAYOUT.hierarchyWidth,
      200,
      400
    ),
    inspectorWidth: clampNumber(
      input.inspectorWidth,
      DEFAULT_WORKSPACE_LAYOUT.inspectorWidth,
      280,
      520
    ),
    bottomHeight: clampNumber(
      input.bottomHeight,
      DEFAULT_WORKSPACE_LAYOUT.bottomHeight,
      120,
      360
    ),
    showViewportStats:
      typeof input.showViewportStats === "boolean"
        ? input.showViewportStats
        : DEFAULT_WORKSPACE_LAYOUT.showViewportStats,
    showGrid:
      typeof input.showGrid === "boolean"
        ? input.showGrid
        : DEFAULT_WORKSPACE_LAYOUT.showGrid
  };
}

export function loadWorkspaceLayout(storage?: StorageLike | null): WorkspaceLayoutState {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return { ...DEFAULT_WORKSPACE_LAYOUT };
  try {
    const raw = store.getItem(WORKSPACE_LAYOUT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_WORKSPACE_LAYOUT };
    const parsed = JSON.parse(raw) as Partial<WorkspaceLayoutState>;
    return clampLayout(parsed);
  } catch {
    return { ...DEFAULT_WORKSPACE_LAYOUT };
  }
}

export function saveWorkspaceLayout(
  layout: WorkspaceLayoutState,
  storage?: StorageLike | null
): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    store.setItem(WORKSPACE_LAYOUT_STORAGE_KEY, JSON.stringify(clampLayout(layout)));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function resetWorkspaceLayout(storage?: StorageLike | null): WorkspaceLayoutState {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (store) {
    try {
      store.removeItem(WORKSPACE_LAYOUT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  return { ...DEFAULT_WORKSPACE_LAYOUT };
}
