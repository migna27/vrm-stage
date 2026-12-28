import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const playerDistDir = path.join(rootDir, "apps", "player", "dist");
const playerDistIndex = path.join(playerDistDir, "index.html");
const playerSingleHtml = path.join(rootDir, "apps", "player", "dist-single", "index.html");
const editorPresetVrma = path.join(rootDir, "apps", "editor", "public", "presets", "test.vrma");
const tauriRuntimeDir = path.join(rootDir, "apps", "editor", "src-tauri", "resources", "player-runtime");
const editorPublicRuntimeDir = path.join(rootDir, "apps", "editor", "public", "player-runtime");

function assertExists(filePath, label) {
  if (!fs.existsSync(filePath)) {
    console.error(`[prepare-player-runtime] Missing ${label}: ${filePath}`);
    process.exit(1);
  }
}

function cleanDirKeepingGitkeep(dir) {
  fs.mkdirSync(dir, { recursive: true });
  for (const entry of fs.readdirSync(dir)) {
    if (entry === ".gitkeep") continue;
    fs.rmSync(path.join(dir, entry), { recursive: true, force: true });
  }
}

function copyRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyRecursive(srcPath, dstPath);
    } else {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function formatSize(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

assertExists(playerDistIndex, "apps/player/dist/index.html");
assertExists(playerSingleHtml, "apps/player/dist-single/index.html");

// Copy local offline test.vrma preset into player dist if present
if (fs.existsSync(editorPresetVrma)) {
  const playerPresetsDir = path.join(playerDistDir, "presets");
  fs.mkdirSync(playerPresetsDir, { recursive: true });
  fs.copyFileSync(editorPresetVrma, path.join(playerPresetsDir, "test.vrma"));
}

// 1. Populate Tauri desktop bundled resources directory
cleanDirKeepingGitkeep(tauriRuntimeDir);
copyRecursive(playerDistDir, tauriRuntimeDir);
fs.copyFileSync(playerSingleHtml, path.join(tauriRuntimeDir, "standalone-template.html"));

// 2. Populate editor public/player-runtime for browser/dev exports
fs.rmSync(editorPublicRuntimeDir, { recursive: true, force: true });
fs.mkdirSync(editorPublicRuntimeDir, { recursive: true });
fs.copyFileSync(playerSingleHtml, path.join(editorPublicRuntimeDir, "standalone-template.html"));

const singleSize = fs.statSync(playerSingleHtml).size;
const distIndexSize = fs.statSync(playerDistIndex).size;
console.log(
  `[prepare-player-runtime] Ready! dist/index.html=${formatSize(distIndexSize)}, standalone-template.html=${formatSize(singleSize)}`
);
