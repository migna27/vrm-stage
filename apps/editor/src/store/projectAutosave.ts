import { validateProject, type VRMStageProject } from "@vrmstage/project-schema";

const AUTOSAVE_STORAGE_KEY = "vrmstage:editor-autosave:v1";

export interface EditorAutosavePayload {
  savedAt: string;
  project: VRMStageProject;
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Restricted storage environment
  }
  return null;
}

export function saveProjectAutosave(project: VRMStageProject): string | null {
  const storage = getStorage();
  if (!storage) return null;
  const savedAt = new Date().toISOString();
  const payload: EditorAutosavePayload = { savedAt, project };
  try {
    storage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(payload));
    return savedAt;
  } catch {
    return null;
  }
}

export function loadProjectAutosave(): EditorAutosavePayload | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(AUTOSAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<EditorAutosavePayload>;
    if (!parsed || typeof parsed.savedAt !== "string" || !parsed.project) {
      return null;
    }
    const errors = validateProject(parsed.project).filter((i) => i.severity === "error");
    if (errors.length > 0) {
      return null;
    }
    return {
      savedAt: parsed.savedAt,
      project: parsed.project
    };
  } catch {
    return null;
  }
}

export function clearProjectAutosave(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(AUTOSAVE_STORAGE_KEY);
  } catch {
    // Ignore errors
  }
}
