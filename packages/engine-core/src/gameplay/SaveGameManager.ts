import type { SaveSlotData } from "@vrmstage/project-schema";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const DEFAULT_SAVE_SLOTS = ["slot_1", "slot_2", "slot_3", "slot_4"] as const;

export interface SaveSlotEntry {
  slotId: string;
  data: SaveSlotData | null;
}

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

function resolveDefaultStorage(): StorageLike {
  try {
    if (typeof globalThis !== "undefined" && "localStorage" in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Restricted sandbox or SSR environment: fall back to in-memory storage.
  }
  return createMemoryStorage();
}

function sanitizeKey(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return cleaned || "default";
}

/**
 * Persistent 4-slot Save/Load manager using localStorage with automatic in-memory fallback
 * for headless/Node test environments.
 */
export class SaveGameManager {
  private storage: StorageLike;
  private projectKey: string;

  constructor(options?: { storage?: StorageLike; projectKey?: string }) {
    this.storage = options?.storage ?? resolveDefaultStorage();
    this.projectKey = sanitizeKey(options?.projectKey ?? "default");
  }

  setProjectKey(key: string): void {
    this.projectKey = sanitizeKey(key);
  }

  getProjectKey(): string {
    return this.projectKey;
  }

  private buildKey(slotId: string): string {
    return `vrmstage_save::${this.projectKey}::${slotId}`;
  }

  save(slotId: string, data: SaveSlotData): SaveSlotData {
    const normalized: SaveSlotData = {
      ...data,
      slotId
    };
    this.storage.setItem(this.buildKey(slotId), JSON.stringify(normalized));
    return normalized;
  }

  load(slotId: string): SaveSlotData | null {
    const raw = this.storage.getItem(this.buildKey(slotId));
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as SaveSlotData;
      if (!parsed || typeof parsed !== "object" || typeof parsed.sceneId !== "string") {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  delete(slotId: string): void {
    this.storage.removeItem(this.buildKey(slotId));
  }

  listSlots(slotIds: readonly string[] = DEFAULT_SAVE_SLOTS): SaveSlotEntry[] {
    return slotIds.map((slotId) => ({
      slotId,
      data: this.load(slotId)
    }));
  }

  hasAnySave(slotIds: readonly string[] = DEFAULT_SAVE_SLOTS): boolean {
    return slotIds.some((slotId) => this.load(slotId) !== null);
  }
}
