export interface HistoryEntry<T> {
  label: string;
  before: T;
  after: T;
  timestamp: number;
}

/**
 * Creates a deep immutable snapshot of state so Undo/Redo entries cannot mutate each other.
 */
export function createSnapshotClone<T>(value: T): T {
  if (typeof structuredClone === "function") {
    try {
      return structuredClone(value);
    } catch {
      // Fallback for edge cases with non-cloneable references
    }
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Command / Memento History stack supporting Undo/Redo and time-window coalescing
 * so rapid slider edits collapse into a single reversible step.
 */
export class CommandHistoryStack<T> {
  private past: HistoryEntry<T>[] = [];
  private future: HistoryEntry<T>[] = [];
  private readonly maxEntries: number;
  private readonly coalesceWindowMs: number;

  constructor(maxEntries = 50, coalesceWindowMs = 350) {
    this.maxEntries = maxEntries;
    this.coalesceWindowMs = coalesceWindowMs;
  }

  record(label: string, before: T, after: T): void {
    const now = Date.now();
    const last = this.past[this.past.length - 1];

    if (last && last.label === label && now - last.timestamp <= this.coalesceWindowMs) {
      last.after = after;
      last.timestamp = now;
      this.future = [];
      return;
    }

    this.past.push({ label, before, after, timestamp: now });
    if (this.past.length > this.maxEntries) {
      this.past.shift();
    }
    this.future = [];
  }

  undo(): { snapshot: T; label: string } | null {
    const entry = this.past.pop();
    if (!entry) return null;
    this.future.push(entry);
    return {
      snapshot: createSnapshotClone(entry.before),
      label: entry.label
    };
  }

  redo(): { snapshot: T; label: string } | null {
    const entry = this.future.pop();
    if (!entry) return null;
    this.past.push(entry);
    return {
      snapshot: createSnapshotClone(entry.after),
      label: entry.label
    };
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  getUndoLabel(): string | null {
    return this.past[this.past.length - 1]?.label ?? null;
  }

  getRedoLabel(): string | null {
    return this.future[this.future.length - 1]?.label ?? null;
  }

  clear(): void {
    this.past = [];
    this.future = [];
  }

  getCounts(): { past: number; future: number } {
    return { past: this.past.length, future: this.future.length };
  }
}
