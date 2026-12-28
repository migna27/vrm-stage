import type { AssetEntry, AssetKind, VRMStageProject } from "@vrmstage/project-schema";
import {
  buildLauncherScripts,
  buildStandalonePlayableHtml,
  buildWebPlayableZip,
  collectExportableAssets,
  injectProjectIntoPlayerHtml,
  type StandaloneHtmlExportResult,
  type WebZipExportResult
} from "./GameExporter";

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

  async loadStandalonePlayerTemplate(): Promise<string> {
    if (isTauriDesktop()) {
      try {
        return await invokeTauri<string>("read_standalone_player_template");
      } catch {
        // Fall through to fetch fallback for dev server mode
      }
    }
    const resp = await fetch("./player-runtime/standalone-template.html");
    if (!resp.ok) {
      throw new Error(
        "No se encontró la plantilla del runtime jugable (standalone-template.html). Ejecuta 'pnpm build:player' primero."
      );
    }
    return resp.text();
  },

  async exportStandalonePlayableHtml(
    project: VRMStageProject,
    assetBlobs: Map<string, Blob>
  ): Promise<{ target: string; result: StandaloneHtmlExportResult }> {
    const templateHtml = await this.loadStandalonePlayerTemplate();
    const result = await buildStandalonePlayableHtml(templateHtml, project, assetBlobs);
    const blob = new Blob([result.html], { type: "text/html;charset=utf-8" });
    const target = await this.saveBinaryBlob(blob, result.fileName);
    return { target, result };
  },

  async exportWebPlayableZip(
    project: VRMStageProject,
    assetBlobs: Map<string, Blob>
  ): Promise<{ target: string; result: WebZipExportResult }> {
    const templateHtml = await this.loadStandalonePlayerTemplate();
    const result = await buildWebPlayableZip(templateHtml, project, assetBlobs);
    const copy = new Uint8Array(result.zipBytes.byteLength);
    copy.set(result.zipBytes);
    const blob = new Blob([copy], { type: "application/zip" });
    const target = await this.saveBinaryBlob(blob, result.fileName);
    return { target, result };
  },

  async exportDesktopPlayableFolder(
    project: VRMStageProject,
    assetBlobs: Map<string, Blob>
  ): Promise<{ target: string; assetCount: number; totalAssetBytes: number }> {
    if (!isTauriDesktop()) {
      throw new Error("La exportación directa a carpeta solo está disponible en la app de escritorio.");
    }
    const bundle = await collectExportableAssets(project, assetBlobs);
    const json = JSON.stringify(bundle.portableProject, null, 2);
    const scripts = buildLauncherScripts(project.meta.title);

    let standaloneHtml: string | null = null;
    try {
      const templateHtml = await this.loadStandalonePlayerTemplate();
      const built = await buildStandalonePlayableHtml(templateHtml, project, assetBlobs);
      standaloneHtml = built.html;
    } catch {
      standaloneHtml = null;
    }

    const serializedAssets = bundle.assets.map((item) => ({
      name: item.safeName,
      bytes: Array.from(item.bytes)
    }));

    const outDir = await invokeTauri<string>("export_playable_project", {
      projectName: project.meta.title || "VRMStageGame",
      projectJson: json,
      assets: serializedAssets,
      standaloneHtml,
      batLauncher: scripts.batLauncher,
      shLauncher: scripts.shLauncher,
      launcherReadme: scripts.readme
    });
    return {
      target: outDir,
      assetCount: bundle.assets.length,
      totalAssetBytes: bundle.totalAssetBytes
    };
  },

  async openFolderInExplorer(path: string): Promise<void> {
    if (!isTauriDesktop()) return;
    await invokeTauri<void>("open_path_in_explorer", { path });
  },

  /** Legacy helper preserved for direct manifest-only export when needed */
  async exportPlayableBundle(
    project: VRMStageProject,
    assetBlobs: Map<string, Blob>
  ): Promise<{ target: string; mode: "desktop_folder" | "web_bundle" }> {
    if (isTauriDesktop()) {
      const res = await this.exportDesktopPlayableFolder(project, assetBlobs);
      return { target: res.target, mode: "desktop_folder" };
    }
    const res = await this.exportWebPlayableZip(project, assetBlobs);
    return { target: res.target, mode: "web_bundle" };
  },

  /** Builds a standalone HTML string synchronously from an existing template */
  injectProjectHtml(templateHtml: string, project: VRMStageProject): string {
    return injectProjectIntoPlayerHtml(templateHtml, project);
  }
};
