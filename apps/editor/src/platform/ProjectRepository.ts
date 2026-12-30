import {
  createProjectId,
  validateProject,
  type ProjectGenre,
  type VRMStageProject
} from "@vrmstage/project-schema";

export interface SavedProjectSummary {
  id: string;
  title: string;
  author: string;
  description: string;
  genre: ProjectGenre;
  sceneCount: number;
  characterCount: number;
  createdAt: string;
  updatedAt: string;
  thumbnailDataUrl?: string;
}

export interface SavedProjectRecord extends SavedProjectSummary {
  project: VRMStageProject;
}

export interface ProjectStorageBackend {
  listSummaries(): Promise<SavedProjectSummary[]>;
  getRecord(id: string): Promise<SavedProjectRecord | null>;
  putRecord(record: SavedProjectRecord, blobs?: Map<string, Blob>): Promise<void>;
  getBlobs(projectId: string): Promise<Map<string, Blob>>;
  deleteRecord(id: string): Promise<void>;
}

function cloneProject<T>(data: T): T {
  if (typeof structuredClone === "function") {
    return structuredClone(data);
  }
  return JSON.parse(JSON.stringify(data)) as T;
}

function buildSummary(
  project: VRMStageProject,
  id: string,
  createdAt: string,
  updatedAt: string,
  thumbnailDataUrl?: string
): SavedProjectSummary {
  const characterCount = project.scenes.reduce((sum, s) => sum + (s.characters?.length ?? 0), 0);
  const genre: ProjectGenre = project.meta.genre ?? "vn_3d";
  return {
    id,
    title: project.meta.title?.trim() || "Proyecto sin título",
    author: project.meta.author?.trim() || "Creador VRMStage",
    description: project.meta.description?.trim() || "",
    genre,
    sceneCount: project.scenes.length,
    characterCount,
    createdAt,
    updatedAt,
    thumbnailDataUrl
  };
}

function toSummary(record: SavedProjectRecord): SavedProjectSummary {
  return {
    id: record.id,
    title: record.title,
    author: record.author,
    description: record.description,
    genre: record.genre,
    sceneCount: record.sceneCount,
    characterCount: record.characterCount,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    thumbnailDataUrl: record.thumbnailDataUrl
  };
}

export class MemoryProjectStorageBackend implements ProjectStorageBackend {
  private records = new Map<string, SavedProjectRecord>();
  private blobs = new Map<string, Map<string, Blob>>();

  async listSummaries(): Promise<SavedProjectSummary[]> {
    return Array.from(this.records.values()).map(toSummary);
  }

  async getRecord(id: string): Promise<SavedProjectRecord | null> {
    const rec = this.records.get(id);
    if (!rec) return null;
    return {
      ...rec,
      project: cloneProject(rec.project)
    };
  }

  async putRecord(record: SavedProjectRecord, blobs?: Map<string, Blob>): Promise<void> {
    this.records.set(record.id, {
      ...record,
      project: cloneProject(record.project)
    });
    if (blobs) {
      this.blobs.set(record.id, new Map(blobs));
    }
  }

  async getBlobs(projectId: string): Promise<Map<string, Blob>> {
    const stored = this.blobs.get(projectId);
    return stored ? new Map(stored) : new Map();
  }

  async deleteRecord(id: string): Promise<void> {
    this.records.delete(id);
    this.blobs.delete(id);
  }
}

const DB_NAME = "vrmstage_projects_v1";
const DB_VERSION = 1;
const STORE_PROJECTS = "projects";
const STORE_BLOBS = "asset_blobs";

interface StoredBlobRow {
  key: string;
  projectId: string;
  assetId: string;
  blob: Blob;
}

class IndexedDbProjectStorageBackend implements ProjectStorageBackend {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private fallback = new MemoryProjectStorageBackend();

  private isAvailable(): boolean {
    try {
      return typeof indexedDB !== "undefined";
    } catch {
      return false;
    }
  }

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          db.createObjectStore(STORE_PROJECTS, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_BLOBS)) {
          const blobStore = db.createObjectStore(STORE_BLOBS, { keyPath: "key" });
          blobStore.createIndex("by_project", "projectId", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("No se pudo abrir IndexedDB."));
    });
    return this.dbPromise;
  }

  async listSummaries(): Promise<SavedProjectSummary[]> {
    if (!this.isAvailable()) return this.fallback.listSummaries();
    try {
      const db = await this.openDb();
      return await new Promise<SavedProjectSummary[]>((resolve, reject) => {
        const tx = db.transaction(STORE_PROJECTS, "readonly");
        const req = tx.objectStore(STORE_PROJECTS).getAll();
        req.onsuccess = () => {
          const rows = (req.result as SavedProjectRecord[]) ?? [];
          resolve(rows.map(toSummary));
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      return this.fallback.listSummaries();
    }
  }

  async getRecord(id: string): Promise<SavedProjectRecord | null> {
    if (!this.isAvailable()) return this.fallback.getRecord(id);
    try {
      const db = await this.openDb();
      return await new Promise<SavedProjectRecord | null>((resolve, reject) => {
        const tx = db.transaction(STORE_PROJECTS, "readonly");
        const req = tx.objectStore(STORE_PROJECTS).get(id);
        req.onsuccess = () => resolve((req.result as SavedProjectRecord | undefined) ?? null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return this.fallback.getRecord(id);
    }
  }

  async putRecord(record: SavedProjectRecord, blobs?: Map<string, Blob>): Promise<void> {
    if (!this.isAvailable()) return this.fallback.putRecord(record, blobs);
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const stores = blobs ? [STORE_PROJECTS, STORE_BLOBS] : [STORE_PROJECTS];
        const tx = db.transaction(stores, "readwrite");
        tx.objectStore(STORE_PROJECTS).put(record);
        if (blobs) {
          const blobStore = tx.objectStore(STORE_BLOBS);
          const idx = blobStore.index("by_project");
          const range = IDBKeyRange.only(record.id);
          const delReq = idx.openKeyCursor(range);
          delReq.onsuccess = () => {
            const cursor = delReq.result;
            if (cursor) {
              blobStore.delete(cursor.primaryKey);
              cursor.continue();
            } else {
              for (const [assetId, blob] of blobs.entries()) {
                const row: StoredBlobRow = {
                  key: `${record.id}::${assetId}`,
                  projectId: record.id,
                  assetId,
                  blob
                };
                blobStore.put(row);
              }
            }
          };
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      await this.fallback.putRecord(record, blobs);
    }
  }

  async getBlobs(projectId: string): Promise<Map<string, Blob>> {
    if (!this.isAvailable()) return this.fallback.getBlobs(projectId);
    try {
      const db = await this.openDb();
      return await new Promise<Map<string, Blob>>((resolve, reject) => {
        const tx = db.transaction(STORE_BLOBS, "readonly");
        const idx = tx.objectStore(STORE_BLOBS).index("by_project");
        const req = idx.getAll(IDBKeyRange.only(projectId));
        req.onsuccess = () => {
          const map = new Map<string, Blob>();
          const rows = (req.result as StoredBlobRow[]) ?? [];
          for (const row of rows) {
            map.set(row.assetId, row.blob);
          }
          resolve(map);
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      return this.fallback.getBlobs(projectId);
    }
  }

  async deleteRecord(id: string): Promise<void> {
    if (!this.isAvailable()) return this.fallback.deleteRecord(id);
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_PROJECTS, STORE_BLOBS], "readwrite");
        tx.objectStore(STORE_PROJECTS).delete(id);
        const blobStore = tx.objectStore(STORE_BLOBS);
        const idx = blobStore.index("by_project");
        const req = idx.openKeyCursor(IDBKeyRange.only(id));
        req.onsuccess = () => {
          const cursor = req.result;
          if (cursor) {
            blobStore.delete(cursor.primaryKey);
            cursor.continue();
          }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      await this.fallback.deleteRecord(id);
    }
  }
}

export class ProjectRepository {
  private readonly backend: ProjectStorageBackend;

  constructor(backend: ProjectStorageBackend = new IndexedDbProjectStorageBackend()) {
    this.backend = backend;
  }

  async listProjects(): Promise<SavedProjectSummary[]> {
    const items = await this.backend.listSummaries();
    return [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async openProject(
    id: string
  ): Promise<{ record: SavedProjectRecord; assetBlobs: Map<string, Blob> } | null> {
    const record = await this.backend.getRecord(id);
    if (!record) return null;
    const assetBlobs = await this.backend.getBlobs(id);
    const project = cloneProject(record.project);

    if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      project.assets = (project.assets ?? []).map((asset) => {
        const blob = assetBlobs.get(asset.id);
        if (blob) {
          return { ...asset, url: URL.createObjectURL(blob) };
        }
        return asset;
      });
    }

    return {
      record: { ...record, project },
      assetBlobs
    };
  }

  async saveProject(
    project: VRMStageProject,
    opts?: { assetBlobs?: Map<string, Blob>; thumbnailDataUrl?: string | null }
  ): Promise<SavedProjectSummary> {
    const now = new Date().toISOString();
    const id = project.meta.id?.trim() || createProjectId();
    const existing = await this.backend.getRecord(id);
    const createdAt = project.meta.createdAt || existing?.createdAt || now;
    const nextProject = cloneProject(project);
    nextProject.meta = {
      ...nextProject.meta,
      id,
      genre: nextProject.meta.genre ?? existing?.genre ?? "vn_3d",
      createdAt,
      updatedAt: now
    };
    const thumbnail =
      opts?.thumbnailDataUrl !== undefined
        ? opts.thumbnailDataUrl ?? existing?.thumbnailDataUrl
        : existing?.thumbnailDataUrl;

    const summary = buildSummary(nextProject, id, createdAt, now, thumbnail);
    const record: SavedProjectRecord = { ...summary, project: nextProject };
    await this.backend.putRecord(record, opts?.assetBlobs);
    return summary;
  }

  async duplicateProject(id: string): Promise<SavedProjectSummary | null> {
    const existing = await this.backend.getRecord(id);
    if (!existing) return null;
    const blobs = await this.backend.getBlobs(id);
    const now = new Date().toISOString();
    const nextId = createProjectId();
    const clonedProject = cloneProject(existing.project);
    clonedProject.meta = {
      ...clonedProject.meta,
      id: nextId,
      title: `${existing.title} (Copia)`,
      createdAt: now,
      updatedAt: now
    };
    const summary = buildSummary(
      clonedProject,
      nextId,
      now,
      now,
      existing.thumbnailDataUrl
    );
    await this.backend.putRecord({ ...summary, project: clonedProject }, blobs);
    return summary;
  }

  async renameProject(id: string, title: string): Promise<SavedProjectSummary | null> {
    const cleanTitle = title.trim();
    if (!cleanTitle) return null;
    const existing = await this.backend.getRecord(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const nextProject = cloneProject(existing.project);
    nextProject.meta = {
      ...nextProject.meta,
      id,
      title: cleanTitle,
      updatedAt: now
    };
    const summary = buildSummary(
      nextProject,
      id,
      existing.createdAt,
      now,
      existing.thumbnailDataUrl
    );
    await this.backend.putRecord({ ...summary, project: nextProject });
    return summary;
  }

  async deleteProject(id: string): Promise<void> {
    await this.backend.deleteRecord(id);
  }

  async importProjectJson(
    project: VRMStageProject,
    opts?: { assetBlobs?: Map<string, Blob>; thumbnailDataUrl?: string }
  ): Promise<SavedProjectSummary> {
    const errors = validateProject(project).filter((i) => i.severity === "error");
    if (errors.length > 0) {
      throw new Error(`Proyecto inválido: ${errors[0].message}`);
    }
    const now = new Date().toISOString();
    let id = project.meta.id?.trim() || createProjectId();
    const existing = await this.backend.getRecord(id);
    if (existing) {
      id = createProjectId();
    }
    const nextProject = cloneProject(project);
    nextProject.meta = {
      ...nextProject.meta,
      id,
      genre: nextProject.meta.genre ?? "vn_3d",
      createdAt: nextProject.meta.createdAt || now,
      updatedAt: now
    };
    const summary = buildSummary(
      nextProject,
      id,
      nextProject.meta.createdAt!,
      now,
      opts?.thumbnailDataUrl
    );
    await this.backend.putRecord(
      { ...summary, project: nextProject },
      opts?.assetBlobs ?? new Map()
    );
    return summary;
  }
}

export const projectRepository = new ProjectRepository();
