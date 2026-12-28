import { isTauriDesktop } from "./PlatformBridge";

const RELEASES_PAGE_URL = "https://github.com/migna27/vrm-stage/releases";
const LATEST_RELEASE_API_URL = "https://api.github.com/repos/migna27/vrm-stage/releases/latest";

export interface UpdateDownloadProgress {
  downloadedBytes: number;
  totalBytes: number | null;
  percent: number | null;
  stage: "started" | "progress" | "finished";
}

export interface AvailableUpdateInfo {
  available: boolean;
  currentVersion: string;
  version?: string;
  date?: string;
  notes?: string;
  downloadUrl?: string;
  isDesktopUpdater: boolean;
  downloadAndInstall?: (onProgress: (p: UpdateDownloadProgress) => void) => Promise<void>;
}

export function compareSemver(a: string, b: string): number {
  const cleanA = a.replace(/^v/i, "").split("-")[0].split(".").map((n) => Number.parseInt(n, 10) || 0);
  const cleanB = b.replace(/^v/i, "").split("-")[0].split(".").map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(cleanA.length, cleanB.length, 3);
  for (let i = 0; i < len; i++) {
    const va = cleanA[i] ?? 0;
    const vb = cleanB[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export async function getCurrentAppVersion(): Promise<string> {
  if (isTauriDesktop()) {
    try {
      const { getVersion } = await import("@tauri-apps/api/app");
      return await getVersion();
    } catch {
      // Fallback to compile-time version
    }
  }
  return typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "0.1.0";
}

export async function checkForUpdates(): Promise<AvailableUpdateInfo> {
  const currentVersion = await getCurrentAppVersion();

  if (isTauriDesktop()) {
    const { check } = await import("@tauri-apps/plugin-updater");
    const { relaunch } = await import("@tauri-apps/plugin-process");
    const update = await check({ timeout: 15000 });

    if (!update) {
      return {
        available: false,
        currentVersion,
        isDesktopUpdater: true
      };
    }

    return {
      available: true,
      currentVersion: update.currentVersion || currentVersion,
      version: update.version,
      date: update.date,
      notes: update.body,
      isDesktopUpdater: true,
      downloadAndInstall: async (onProgress) => {
        let downloaded = 0;
        let total: number | null = null;
        await update.downloadAndInstall((event) => {
          if (event.event === "Started") {
            total = event.data.contentLength ?? null;
            onProgress({
              downloadedBytes: 0,
              totalBytes: total,
              percent: total ? 0 : null,
              stage: "started"
            });
          } else if (event.event === "Progress") {
            downloaded += event.data.chunkLength;
            onProgress({
              downloadedBytes: downloaded,
              totalBytes: total,
              percent: total && total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : null,
              stage: "progress"
            });
          } else if (event.event === "Finished") {
            onProgress({
              downloadedBytes: downloaded,
              totalBytes: total,
              percent: 100,
              stage: "finished"
            });
          }
        });
        await relaunch();
      }
    };
  }

  // Browser / web preview fallback via GitHub Releases REST API
  const resp = await fetch(LATEST_RELEASE_API_URL, {
    headers: { Accept: "application/vnd.github+json" }
  });
  if (resp.status === 404) {
    return {
      available: false,
      currentVersion,
      downloadUrl: RELEASES_PAGE_URL,
      isDesktopUpdater: false
    };
  }
  if (!resp.ok) {
    throw new Error(`No se pudo consultar actualizaciones (HTTP ${resp.status}).`);
  }

  const release = (await resp.json()) as {
    tag_name?: string;
    published_at?: string;
    body?: string;
    html_url?: string;
  };
  const remoteVersion = (release.tag_name ?? "").replace(/^v/i, "");
  const isNewer = Boolean(remoteVersion) && compareSemver(remoteVersion, currentVersion) > 0;

  return {
    available: isNewer,
    currentVersion,
    version: remoteVersion || undefined,
    date: release.published_at,
    notes: release.body,
    downloadUrl: release.html_url || RELEASES_PAGE_URL,
    isDesktopUpdater: false
  };
}
