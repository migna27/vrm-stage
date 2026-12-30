import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";
import { validateProject, type VRMStageProject } from "@vrmstage/project-schema";

export interface EmbeddedAssetPayload {
  mime: string;
  base64: string;
}

export interface CollectedExportAsset {
  assetId: string;
  originalUrl: string;
  safeName: string;
  bundlePath: string;
  mime: string;
  bytes: Uint8Array;
}

export interface CollectedExportBundle {
  portableProject: VRMStageProject;
  assets: CollectedExportAsset[];
  totalAssetBytes: number;
}

export interface StandaloneHtmlExportResult {
  fileName: string;
  html: string;
  totalBytes: number;
  embeddedAssetCount: number;
}

export interface WebZipExportResult {
  fileName: string;
  zipBytes: Uint8Array;
  totalBytes: number;
  assetCount: number;
}

export function sanitizeSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "vrmstage-game"
  );
}

export function sanitizeAssetFileName(name: string, usedNames: Set<string>): string {
  const base = name.split(/[/\\]/).pop() || "asset.bin";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_") || "asset.bin";
  if (!usedNames.has(cleaned.toLowerCase())) {
    usedNames.add(cleaned.toLowerCase());
    return cleaned;
  }

  const dotIdx = cleaned.lastIndexOf(".");
  const stem = dotIdx > 0 ? cleaned.slice(0, dotIdx) : cleaned;
  const ext = dotIdx > 0 ? cleaned.slice(dotIdx) : "";
  let counter = 2;
  while (counter < 10000) {
    const candidate = `${stem}_${counter}${ext}`;
    if (!usedNames.has(candidate.toLowerCase())) {
      usedNames.add(candidate.toLowerCase());
      return candidate;
    }
    counter++;
  }
  return `${stem}_${Date.now()}${ext}`;
}

export function guessMimeType(fileName: string, fallback = "application/octet-stream"): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".vrm") || lower.endsWith(".glb") || lower.endsWith(".vrma")) {
    return "model/gltf-binary";
  }
  if (lower.endsWith(".gltf")) return "model/gltf+json";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".ogg")) return "audio/ogg";
  if (lower.endsWith(".m4a")) return "audio/mp4";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mp4")) return "video/mp4";
  if (lower.endsWith(".json")) return "application/json";
  if (lower.endsWith(".onnx")) return "application/octet-stream";
  if (lower.endsWith(".glsl") || lower.endsWith(".frag") || lower.endsWith(".vert")) {
    return "text/plain";
  }
  return fallback;
}

export function escapeJsonForHtmlScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Safely injects project manifest (and optional embedded base64 assets) into a built
 * apps/player HTML template using replacer callbacks to prevent $-token substitution bugs.
 */
export function injectProjectIntoPlayerHtml(
  templateHtml: string,
  project: VRMStageProject,
  embeddedAssets?: Record<string, EmbeddedAssetPayload>
): string {
  const safeTitle = escapeHtmlText(project.meta.title || "VRMStage Game");
  let html = templateHtml.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${safeTitle}</title>`);

  const scriptParts = [`window.__VRMSTAGE_PROJECT__=${escapeJsonForHtmlScript(project)};`];
  if (embeddedAssets && Object.keys(embeddedAssets).length > 0) {
    scriptParts.push(
      `window.__VRMSTAGE_EMBEDDED_ASSETS__=${escapeJsonForHtmlScript(embeddedAssets)};`
    );
  }
  const injectTag = `<script>${scriptParts.join("")}</script>`;

  if (/<\/head>/i.test(html)) {
    html = html.replace(/<\/head>/i, () => `${injectTag}</head>`);
  } else {
    html = `${injectTag}\n${html}`;
  }
  return html;
}

export function buildLauncherScripts(projectTitle: string): {
  batLauncher: string;
  shLauncher: string;
  readme: string;
} {
  const cleanTitle = projectTitle || "VRMStage Game";
  const batLauncher = [
    "@echo off",
    "setlocal",
    `title ${cleanTitle}`,
    "where python >nul 2>nul",
    "if %errorlevel%==0 (",
    "  echo Iniciando servidor local en http://127.0.0.1:4173 ...",
    "  start \"\" http://127.0.0.1:4173",
    "  python -m http.server 4173 --bind 127.0.0.1",
    "  goto :eof",
    ")",
    "where py >nul 2>nul",
    "if %errorlevel%==0 (",
    "  echo Iniciando servidor local en http://127.0.0.1:4173 ...",
    "  start \"\" http://127.0.0.1:4173",
    "  py -m http.server 4173 --bind 127.0.0.1",
    "  goto :eof",
    ")",
    "where npx >nul 2>nul",
    "if %errorlevel%==0 (",
    "  start \"\" http://127.0.0.1:4173",
    "  npx --yes serve -l 4173 .",
    "  goto :eof",
    ")",
    "echo No se encontro Python ni Node.js. Abriendo index.html directamente...",
    "start \"\" \"%~dp0index.html\"",
    ""
  ].join("\r\n");

  const shLauncher = [
    "#!/usr/bin/env bash",
    "set -euo pipefail",
    "cd \"$(dirname \"$0\")\"",
    "PORT=4173",
    "if command -v python3 >/dev/null 2>&1; then",
    "  (sleep 1 && (xdg-open \"http://127.0.0.1:${PORT}\" 2>/dev/null || open \"http://127.0.0.1:${PORT}\" 2>/dev/null || true)) &",
    "  echo \"Ejecutando ${cleanTitle} en http://127.0.0.1:${PORT} (Ctrl+C para salir)\"",
    "  python3 -m http.server \"${PORT}\" --bind 127.0.0.1",
    "else",
    "  xdg-open ./index.html 2>/dev/null || open ./index.html 2>/dev/null || echo \"Abre index.html en tu navegador.\"",
    "fi",
    ""
  ].join("\n");

  const readme = [
    `=== ${cleanTitle} ===`,
    "Exportado con VRMStage Game Engine.",
    "",
    "Como jugar localmente:",
    "- Opcion 1 (mas facil): si esta carpeta incluye Jugar-Offline.html, haz doble clic en el.",
    "- Opcion 2 (Windows): ejecuta Jugar-Windows.bat.",
    "- Opcion 3 (macOS / Linux): ejecuta chmod +x jugar-mac-linux.sh && ./jugar-mac-linux.sh.",
    "",
    "Publicar en web (itch.io / Netlify / GitHub Pages):",
    "- Sube el archivo .zip completo o el contenido de esta carpeta.",
    "- Asegúrate de mantener index.html, project.vrmproj.json y la carpeta assets/ juntos.",
    "",
    "Controles:",
    "- Novela Visual: Clic, Espacio o Enter para avanzar; teclas 1-9 para elegir.",
    "- Modo 3a Persona: WASD / Flechas, Shift para correr, Espacio para saltar, Gamepad o controles tactiles.",
    ""
  ].join("\n");

  return { batLauncher, shLauncher, readme };
}

export async function collectExportableAssets(
  project: VRMStageProject,
  assetBlobs: Map<string, Blob>
): Promise<CollectedExportBundle> {
  const usedNames = new Set<string>();
  const collected: CollectedExportAsset[] = [];
  let totalAssetBytes = 0;

  const portableAssets = await Promise.all(
    project.assets.map(async (asset) => {
      let bytes: Uint8Array | null = null;
      let mime = guessMimeType(asset.name);

      const blob = assetBlobs.get(asset.id);
      if (blob) {
        mime = blob.type || mime;
        bytes = new Uint8Array(await blob.arrayBuffer());
      } else if (
        typeof fetch === "function" &&
        (asset.url.startsWith("./") || asset.url.startsWith("/"))
      ) {
        try {
          const resp = await fetch(asset.url);
          if (resp.ok) {
            mime = resp.headers.get("content-type")?.split(";")[0]?.trim() || mime;
            bytes = new Uint8Array(await resp.arrayBuffer());
          }
        } catch {
          // Leave URL untouched if local fetch fails
        }
      }

      if (!bytes) {
        return { ...asset };
      }

      const safeName = sanitizeAssetFileName(asset.bundlePath || asset.name, usedNames);
      const bundlePath = `assets/${safeName}`;
      totalAssetBytes += bytes.byteLength;
      collected.push({
        assetId: asset.id,
        originalUrl: asset.url,
        safeName,
        bundlePath,
        mime,
        bytes
      });

      return {
        ...asset,
        url: `./${bundlePath}`,
        bundlePath,
        sizeBytes: bytes.byteLength
      };
    })
  );

  return {
    portableProject: {
      ...project,
      assets: portableAssets
    },
    assets: collected,
    totalAssetBytes
  };
}

export async function buildStandalonePlayableHtml(
  templateHtml: string,
  project: VRMStageProject,
  assetBlobs: Map<string, Blob>
): Promise<StandaloneHtmlExportResult> {
  const bundle = await collectExportableAssets(project, assetBlobs);
  const embedded: Record<string, EmbeddedAssetPayload> = {};
  for (const item of bundle.assets) {
    embedded[item.assetId] = {
      mime: item.mime,
      base64: uint8ToBase64(item.bytes)
    };
  }

  const html = injectProjectIntoPlayerHtml(templateHtml, bundle.portableProject, embedded);
  const fileName = `${sanitizeSlug(project.meta.title)}.html`;
  return {
    fileName,
    html,
    totalBytes: new TextEncoder().encode(html).byteLength,
    embeddedAssetCount: bundle.assets.length
  };
}

export async function buildWebPlayableZip(
  templateHtml: string,
  project: VRMStageProject,
  assetBlobs: Map<string, Blob>
): Promise<WebZipExportResult> {
  const bundle = await collectExportableAssets(project, assetBlobs);
  const indexHtml = injectProjectIntoPlayerHtml(templateHtml, bundle.portableProject);
  const scripts = buildLauncherScripts(project.meta.title);

  const files: Zippable = {
    "index.html": [strToU8(indexHtml), { level: 6 }],
    "project.vrmproj.json": [strToU8(JSON.stringify(bundle.portableProject, null, 2)), { level: 6 }],
    "Jugar-Windows.bat": [strToU8(scripts.batLauncher), { level: 6 }],
    "jugar-mac-linux.sh": [strToU8(scripts.shLauncher), { level: 6 }],
    "LEEME.txt": [strToU8(scripts.readme), { level: 6 }]
  };

  for (const item of bundle.assets) {
    files[item.bundlePath] = [item.bytes, { level: 0 }];
  }

  const zipBytes = zipSync(files);
  const fileName = `${sanitizeSlug(project.meta.title)}-web.zip`;
  return {
    fileName,
    zipBytes,
    totalBytes: zipBytes.byteLength,
    assetCount: bundle.assets.length
  };
}

export interface PortableArchiveExportResult {
  fileName: string;
  zipBytes: Uint8Array;
  totalBytes: number;
  assetCount: number;
}

export interface PortableArchiveImportResult {
  project: VRMStageProject;
  assetBlobs: Map<string, Blob>;
  thumbnailDataUrl?: string;
}

export async function buildPortableProjectArchive(
  project: VRMStageProject,
  assetBlobs: Map<string, Blob>,
  thumbnailDataUrl?: string | null
): Promise<PortableArchiveExportResult> {
  const bundle = await collectExportableAssets(project, assetBlobs);
  const entries: Zippable = {
    "project.vrmproj.json": [strToU8(JSON.stringify(bundle.portableProject, null, 2)), { level: 6 }],
    "manifest.json": [
      strToU8(
        JSON.stringify(
          {
            format: "vrmstage-project-archive",
            version: 1,
            title: project.meta.title,
            exportedAt: new Date().toISOString()
          },
          null,
          2
        )
      ),
      { level: 6 }
    ]
  };

  if (thumbnailDataUrl && thumbnailDataUrl.startsWith("data:image/")) {
    entries["thumbnail.txt"] = [strToU8(thumbnailDataUrl), { level: 6 }];
  }

  for (const item of bundle.assets) {
    entries[item.bundlePath] = [item.bytes, { level: 0 }];
  }

  const zipBytes = zipSync(entries, { level: 6 });
  return {
    fileName: `${sanitizeSlug(project.meta.title)}.vrmstage.zip`,
    zipBytes,
    totalBytes: zipBytes.byteLength,
    assetCount: bundle.assets.length
  };
}

export function parsePortableProjectArchive(zipBytes: Uint8Array): PortableArchiveImportResult {
  const files = unzipSync(zipBytes);
  const keys = Object.keys(files);
  const projectKey =
    keys.find((k) => k === "project.vrmproj.json") ??
    keys.find((k) => k.endsWith("/project.vrmproj.json"));

  if (!projectKey) {
    throw new Error("El archivo .vrmstage.zip no contiene project.vrmproj.json.");
  }

  const prefix = projectKey.slice(0, projectKey.length - "project.vrmproj.json".length);
  const parsed = JSON.parse(strFromU8(files[projectKey])) as VRMStageProject;
  const errors = validateProject(parsed).filter((i) => i.severity === "error");
  if (errors.length > 0) {
    throw new Error(`Proyecto inválido en el archivo: ${errors[0].message}`);
  }

  const thumbKey = `${prefix}thumbnail.txt`;
  let thumbnailDataUrl: string | undefined;
  if (files[thumbKey]) {
    const rawThumb = strFromU8(files[thumbKey]).trim();
    if (rawThumb.startsWith("data:image/")) {
      thumbnailDataUrl = rawThumb;
    }
  }

  const assetBlobs = new Map<string, Blob>();
  const canObjectUrl = typeof URL !== "undefined" && typeof URL.createObjectURL === "function";

  const hydratedAssets = (parsed.assets ?? []).map((asset) => {
    const candidates = [
      asset.bundlePath,
      asset.url.replace(/^\.\//, ""),
      `assets/${asset.name}`
    ].filter((v): v is string => Boolean(v));

    let matchedBytes: Uint8Array | undefined;
    for (const candidate of candidates) {
      const normalized = candidate.replace(/^\.\//, "");
      const direct = files[`${prefix}${normalized}`] ?? files[normalized];
      if (direct) {
        matchedBytes = direct;
        break;
      }
    }

    if (!matchedBytes) {
      return asset;
    }

    const copy = new Uint8Array(matchedBytes.byteLength);
    copy.set(matchedBytes);
    const blob = new Blob([copy], { type: guessMimeType(asset.name) });
    assetBlobs.set(asset.id, blob);
    return canObjectUrl ? { ...asset, url: URL.createObjectURL(blob) } : asset;
  });

  return {
    project: { ...parsed, assets: hydratedAssets },
    assetBlobs,
    thumbnailDataUrl
  };
}
