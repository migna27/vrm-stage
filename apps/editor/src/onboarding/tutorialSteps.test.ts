import { describe, expect, it } from "vitest";
import {
  getNextTutorialStepIndex,
  hasCompletedTutorial,
  markTutorialCompleted,
  TUTORIAL_STEPS,
  TUTORIAL_STORAGE_KEY
} from "./tutorialSteps";
import type { StorageLike } from "../store/workspaceLayout";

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

describe("tutorialSteps", () => {
  it("defines 7 unique ordered steps with valid Spanish copy and anchors", () => {
    expect(TUTORIAL_STEPS).toHaveLength(7);
    const ids = new Set(TUTORIAL_STEPS.map((s) => s.id));
    expect(ids.size).toBe(TUTORIAL_STEPS.length);
    for (const step of TUTORIAL_STEPS) {
      expect(step.title.trim().length).toBeGreaterThan(3);
      expect(step.description.trim().length).toBeGreaterThan(10);
      expect(step.tip.trim().length).toBeGreaterThan(5);
      expect(step.targetAnchor).toBeTruthy();
    }
  });

  it("clamps step navigation indices safely", () => {
    expect(getNextTutorialStepIndex(0, -1, 7)).toBe(0);
    expect(getNextTutorialStepIndex(0, 1, 7)).toBe(1);
    expect(getNextTutorialStepIndex(6, 1, 7)).toBe(6);
    expect(getNextTutorialStepIndex(3, 10, 7)).toBe(6);
    expect(getNextTutorialStepIndex(2, -5, 7)).toBe(0);
    expect(getNextTutorialStepIndex(0, 1, 0)).toBe(0);
  });

  it("persists and clears tutorial completion using storage", () => {
    const storage = createMemoryStorage();
    expect(hasCompletedTutorial(storage)).toBe(false);

    markTutorialCompleted(true, storage);
    expect(storage.getItem(TUTORIAL_STORAGE_KEY)).toBe("done");
    expect(hasCompletedTutorial(storage)).toBe(true);

    markTutorialCompleted(false, storage);
    expect(storage.getItem(TUTORIAL_STORAGE_KEY)).toBeNull();
    expect(hasCompletedTutorial(storage)).toBe(false);
  });
});
