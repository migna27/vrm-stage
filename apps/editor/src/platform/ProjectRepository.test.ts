import { describe, expect, it } from "vitest";
import { createNewProject } from "@vrmstage/project-schema";
import { MemoryProjectStorageBackend, ProjectRepository } from "./ProjectRepository";

describe("ProjectRepository", () => {
  it("saves, lists sorted by updatedAt, duplicates, renames, and deletes projects with blobs", async () => {
    const repo = new ProjectRepository(new MemoryProjectStorageBackend());

    const p1 = createNewProject({ title: "Historia A", genre: "vn_3d" });
    const p2 = createNewProject({ title: "Aventura B", genre: "rpg_3d" });
    const blob = new Blob(["demo-vrm"], { type: "application/octet-stream" });
    p1.assets = [
      {
        id: "asset_1",
        name: "hero.vrm",
        kind: "vrm",
        url: "blob:old",
        addedAt: new Date().toISOString()
      }
    ];

    const s1 = await repo.saveProject(p1, {
      assetBlobs: new Map([["asset_1", blob]]),
      thumbnailDataUrl: "data:image/jpeg;base64,AAA"
    });
    // Guarantee distinct updatedAt ordering
    await new Promise((r) => setTimeout(r, 5));
    const s2 = await repo.saveProject(p2);

    const list = await repo.listProjects();
    expect(list).toHaveLength(2);
    expect(list[0].id).toBe(s2.id);
    expect(list[1].id).toBe(s1.id);
    expect(list[1].thumbnailDataUrl).toBe("data:image/jpeg;base64,AAA");
    expect(list[0].genre).toBe("rpg_3d");
    expect(list[1].genre).toBe("vn_3d");

    const opened = await repo.openProject(s1.id);
    expect(opened).not.toBeNull();
    expect(opened!.assetBlobs.get("asset_1")).toBeDefined();
    expect(opened!.record.project.assets[0].id).toBe("asset_1");

    const renamed = await repo.renameProject(s1.id, "Historia A Renombrada");
    expect(renamed?.title).toBe("Historia A Renombrada");

    const dup = await repo.duplicateProject(s1.id);
    expect(dup).not.toBeNull();
    expect(dup!.id).not.toBe(s1.id);
    expect(dup!.title).toBe("Historia A Renombrada (Copia)");
    const dupOpened = await repo.openProject(dup!.id);
    expect(dupOpened?.assetBlobs.size).toBe(1);

    await repo.deleteProject(s2.id);
    const afterDelete = await repo.listProjects();
    expect(afterDelete.some((item) => item.id === s2.id)).toBe(false);
    expect(afterDelete).toHaveLength(2);
  });

  it("imports valid JSON projects and rejects invalid payloads or colliding IDs", async () => {
    const repo = new ProjectRepository(new MemoryProjectStorageBackend());
    const proj = createNewProject({ id: "fixed_id", title: "Importado", genre: "blank" });

    const first = await repo.importProjectJson(proj);
    expect(first.id).toBe("fixed_id");
    expect(first.genre).toBe("blank");
    expect(first.characterCount).toBe(0);

    // Re-importing same ID creates a distinct entry instead of overwriting
    const second = await repo.importProjectJson(proj);
    expect(second.id).not.toBe("fixed_id");
    expect((await repo.listProjects())).toHaveLength(2);

    await expect(
      repo.importProjectJson({ schemaVersion: "9.9.9" } as unknown as typeof proj)
    ).rejects.toThrow("Proyecto inválido");
  });

  it("persists asset blobs and thumbnail when importing portable archive payloads", async () => {
    const repo = new ProjectRepository(new MemoryProjectStorageBackend());
    const proj = createNewProject({ id: "arch_1", title: "Con Recursos", genre: "rpg_3d" });
    const blob = new Blob(["avatar-bytes"], { type: "application/octet-stream" });
    proj.assets.push({
      id: "asset_arch",
      name: "hero.vrm",
      kind: "vrm",
      url: "./assets/hero.vrm",
      addedAt: "2026-12-30T00:00:00.000Z"
    });
    const thumb = "data:image/jpeg;base64,R0lGOD";

    const summary = await repo.importProjectJson(proj, {
      assetBlobs: new Map([["asset_arch", blob]]),
      thumbnailDataUrl: thumb
    });
    expect(summary.thumbnailDataUrl).toBe(thumb);

    const reopened = await repo.openProject(summary.id);
    expect(reopened).not.toBeNull();
    expect(reopened!.assetBlobs.get("asset_arch")).toBeDefined();
    expect(reopened!.record.thumbnailDataUrl).toBe(thumb);
  });
});
