import { describe, expect, it } from "vitest";
import {
  clampLayout,
  DEFAULT_WORKSPACE_LAYOUT,
  loadWorkspaceLayout,
  resetWorkspaceLayout,
  saveWorkspaceLayout,
  WORKSPACE_LAYOUT_STORAGE_KEY,
  type StorageLike
} from "./workspaceLayout";

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    }
  };
}

describe("workspaceLayout", () => {
  it("clamps dock dimensions and rejects invalid values", () => {
    const clamped = clampLayout({
      hierarchyWidth: 50,
      inspectorWidth: 9999,
      bottomHeight: 10,
      bottomTab: "invalid" as unknown as "console",
      showGrid: true
    });
    expect(clamped.hierarchyWidth).toBe(200);
    expect(clamped.inspectorWidth).toBe(520);
    expect(clamped.bottomHeight).toBe(120);
    expect(clamped.bottomTab).toBe("console");
    expect(clamped.showGrid).toBe(true);
    expect(clamped.showHierarchy).toBe(DEFAULT_WORKSPACE_LAYOUT.showHierarchy);
  });

  it("loads defaults when storage is empty or contains malformed JSON", () => {
    const storage = createMemoryStorage();
    expect(loadWorkspaceLayout(storage)).toEqual(DEFAULT_WORKSPACE_LAYOUT);

    storage.setItem(WORKSPACE_LAYOUT_STORAGE_KEY, "{not-valid-json");
    expect(loadWorkspaceLayout(storage)).toEqual(DEFAULT_WORKSPACE_LAYOUT);
  });

  it("saves, loads, and resets persisted workspace layout", () => {
    const storage = createMemoryStorage();
    const custom = {
      ...DEFAULT_WORKSPACE_LAYOUT,
      showHierarchy: false,
      showGrid: true,
      hierarchyWidth: 310,
      inspectorWidth: 420,
      bottomHeight: 240,
      bottomTab: "assets" as const
    };

    saveWorkspaceLayout(custom, storage);
    expect(loadWorkspaceLayout(storage)).toEqual(custom);

    const timelineLayout = { ...custom, bottomTab: "timeline" as const };
    saveWorkspaceLayout(timelineLayout, storage);
    expect(loadWorkspaceLayout(storage).bottomTab).toBe("timeline");

    const reset = resetWorkspaceLayout(storage);
    expect(reset).toEqual(DEFAULT_WORKSPACE_LAYOUT);
    expect(storage.getItem(WORKSPACE_LAYOUT_STORAGE_KEY)).toBeNull();
  });
});
