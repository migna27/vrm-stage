import type { AssetEntry, AssetKind, VRMStageProject } from "@vrmstage/project-schema";

export function isTauriDesktop(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function inferAssetKind(fileName: string): AssetKind {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".vrm")) return "vrm";
  if (lower.endsWith(".vrma")) return "vrma";
  if (lower.endsWith(".glb") || lower.endsWith(".gltf")) return "glb";
  if (lower.endsWith(".webm") || lower.endsWith(".mp4")) return "video";
  if (lower.endsWith(".glsl") || lower.endsWith(".frag") || lower.endsWith(".vert")) return "shader";
  if (lower.endsWith(".onnx")) return "onnx";
  if (lower.endsWith(".mp3") || lower.endsWith(".wav") || lower.endsWith(".ogg") || lower.endsWith(".m4a")) {
    return "audio";
  }
  return "texture";
}

async function invokeTauri<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

/**
 * Abstraction layer between native Tauri v2 desktop APIs and browser fallback (for dev/preview).
 */
export const PlatformBridge = {
  isDesktop: isTauriDesktop,

  fileToAssetEntry(file: File, forcedKind?: AssetKind): AssetEntry {
    const kind = forcedKind ?? inferAssetKind(file.name);
    const id = `asset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const url = URL.createObjectURL(file);
    return {
      id,
      name: file.name,
      kind,
      url,
      bundlePath: `assets/${file.name}`,
      sizeBytes: file.size,
      addedAt: new Date().toISOString()
    };
  },

  async saveProjectJson(project: VRMStageProject): Promise<string> {
    const json = JSON.stringify(project, null, 2);
    if (isTauriDesktop()) {
      return invokeTauri<string>("save_project_json", {
        suggestedName: `${project.meta.title.toLowerCase().replace(/\s+/g, "-") || "proyecto"}.vrmproj.json`,
        jsonContent: json
      });
    }
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.meta.title.toLowerCase().replace(/\s+/g, "-") || "proyecto"}.vrmproj.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    return a.download;
  },

  async openProjectJson(): Promise<string | null> {
    if (isTauriDesktop()) {
      return invokeTauri<string>("load_project_json");
    }
    return null;
  },

  async saveBinaryBlob(blob: Blob, fileName: string): Promise<string> {
    if (isTauriDesktop()) {
      const buffer = await blob.arrayBuffer();
      const bytes = Array.from(new Uint8Array(buffer));
      return invokeTauri<string>("save_binary_file", {
        suggestedName: fileName,
        bytes
      });
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return fileName;
  },

  async exportPlayableBundle(
    project: VRMStageProject,
    assetBlobs: Map<string, Blob>
  ): Promise<{ target: string; mode: "desktop_folder" | "web_bundle" }> {
    // Strip transient blob: URLs and rewrite to relative ./assets/... paths for portability
    const portableProject: VRMStageProject = {
      ...project,
      assets: project.assets.map((a) => ({
        ...a,
        url: a.bundlePath ? `./${a.bundlePath}` : a.url
      }))
    };
    const json = JSON.stringify(portableProject, null, 2);

    if (isTauriDesktop()) {
      const serializedAssets: { name: string; bytes: number[] }[] = [];
      for (const asset of project.assets) {
        const blob = assetBlobs.get(asset.id);
        if (!blob) continue;
        const buf = await blob.arrayBuffer();
        serializedAssets.push({
          name: asset.name,
          bytes: Array.from(new Uint8Array(buf))
        });
      }
      const outDir = await invokeTauri<string>("export_playable_project", {
        projectName: project.meta.title || "VRMStageGame",
        projectJson: json,
        assets: serializedAssets
      });
      return { target: outDir, mode: "desktop_folder" };
    }

    // Browser fallback: download portable project manifest ready to drop into apps/player/public/
    const blob = new Blob([json], { type: "application/json" });
    const name = `${project.meta.title.toLowerCase().replace(/\s+/g, "-") || "game"}.vrmproj.json`;
    await this.saveBinaryBlob(blob, name);
    return { target: name, mode: "web_bundle" };
  }
};
