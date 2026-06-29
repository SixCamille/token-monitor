import { app, BrowserWindow, ipcMain } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { getLiveTokenStats, type LiveTokenStats } from "../core/liveTokenStats.js";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const liveStatsChannel = "codex-tokens:live-stats-updated";
const getLiveStatsChannel = "codex-tokens:get-live-stats";
const liveStatsRefreshMs = 2_000;

type LiveStatsPayload = {
  data: LiveTokenStats | null;
  error?: string;
};

async function createMainWindow(): Promise<void> {
  const window = new BrowserWindow({
    width: 980,
    height: 680,
    minWidth: 820,
    minHeight: 560,
    title: "Codex Token Monitor",
    backgroundColor: "#111315",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(currentDir, "preload.js"),
    },
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;

  if (devServerUrl) {
    await window.loadURL(devServerUrl);
    await publishLiveStats(window);
    return;
  }

  await window.loadFile(path.join(currentDir, "../renderer/index.html"));
  await publishLiveStats(window);
}

async function readLiveStats(): Promise<LiveStatsPayload> {
  try {
    const stats = await getLiveTokenStats();
    return { data: stats ?? null };
  } catch (error) {
    return {
      data: null,
      error: getErrorMessage(error),
    };
  }
}

async function publishLiveStats(window: BrowserWindow): Promise<void> {
  if (window.isDestroyed()) {
    return;
  }

  const payload = await readLiveStats();
  window.webContents.send(liveStatsChannel, payload);
}

function publishLiveStatsToAllWindows(): void {
  for (const window of BrowserWindow.getAllWindows()) {
    void publishLiveStats(window);
  }
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

app.whenReady().then(async () => {
  ipcMain.handle(getLiveStatsChannel, readLiveStats);

  await createMainWindow();

  const liveStatsTimer = setInterval(publishLiveStatsToAllWindows, liveStatsRefreshMs);

  app.on("before-quit", () => {
    clearInterval(liveStatsTimer);
  });

  app.on("activate", async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await createMainWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
