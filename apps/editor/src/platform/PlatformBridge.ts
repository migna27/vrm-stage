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
  },

  exportStandaloneHtmlLauncher(project: VRMStageProject): string {
    const slug = project.meta.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "vrmstage-game";
    const portableProject: VRMStageProject = {
      ...project,
      assets: project.assets.map((a) => ({
        ...a,
        url: a.bundlePath ? `./${a.bundlePath}` : a.url
      }))
    };
    const escapedJson = JSON.stringify(portableProject, null, 2).replace(/</g, "\\u003c");
    const safeTitle = (project.meta.title || "VRMStage Game")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
    const totalChars = project.scenes.reduce((acc, s) => acc + s.characters.length, 0);

    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — VRMStage Launcher</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #020617; color: #e2e8f0; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
    .card { width: 100%; max-width: 560px; background: #0f172a; border: 1px solid #334155; border-radius: 20px; padding: 28px; box-shadow: 0 24px 60px rgba(0,0,0,0.6); }
    h1 { margin: 0 0 8px; font-size: 24px; color: #7dd3fc; }
    p { margin: 0 0 18px; color: #94a3b8; font-size: 14px; line-height: 1.5; }
    .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 20px; }
    .stat { background: #020617; border: 1px solid #1e293b; border-radius: 12px; padding: 10px; text-align: center; }
    .stat strong { display: block; font-size: 18px; color: #f8fafc; }
    .stat span { font-size: 11px; color: #64748b; }
    button { width: 100%; border: 0; border-radius: 12px; background: #0ea5e9; color: #020617; font-weight: 700; font-size: 14px; padding: 12px 16px; cursor: pointer; }
    button:hover { background: #38bdf8; }
    pre { margin: 16px 0 0; background: #020617; border: 1px solid #1e293b; border-radius: 10px; padding: 12px; font-size: 12px; color: #6ee7b7; overflow-x: auto; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${safeTitle}</h1>
    <p>Lanzador portable generado por <strong>VRMStage</strong>. Este archivo incluye el manifiesto completo del proyecto embebido para distribuirlo junto a <code>apps/player</code>.</p>
    <div class="stats">
      <div class="stat"><strong>${project.scenes.length}</strong><span>Escenas</span></div>
      <div class="stat"><strong>${totalChars}</strong><span>Personajes</span></div>
      <div class="stat"><strong>${project.dialogues.length}</strong><span>Diálogos</span></div>
      <div class="stat"><strong>${project.cinematics.length}</strong><span>Cinemáticas</span></div>
    </div>
    <button id="dl-btn">Descargar project.vrmproj.json</button>
    <pre>1. Coloca project.vrmproj.json en apps/player/public/
2. Ejecuta: pnpm --filter @vrmstage/player dev</pre>
  </div>
  <script id="vrmstage-project" type="application/json">${escapedJson}</script>
  <script>
    document.getElementById("dl-btn").addEventListener("click", function () {
      var raw = document.getElementById("vrmstage-project").textContent || "{}";
      var blob = new Blob([raw], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "project.vrmproj.json";
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
    });
  </script>
</body>
</html>`;

    const fileName = `${slug}.launcher.html`;
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return fileName;
  }
};
