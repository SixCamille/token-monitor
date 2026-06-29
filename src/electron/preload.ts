import { contextBridge, ipcRenderer } from "electron";

import type { LiveStatsPayload } from "../renderer/src/types/codexTokens.js";

const liveStatsChannel = "codex-tokens:live-stats-updated";
const getLiveStatsChannel = "codex-tokens:get-live-stats";

contextBridge.exposeInMainWorld("codexTokens", {
  appVersion: process.env.npm_package_version ?? "0.1.0",
  platform: process.platform,
  getLiveStats: () => ipcRenderer.invoke(getLiveStatsChannel) as Promise<LiveStatsPayload>,
  onLiveStatsUpdated: (callback: (payload: LiveStatsPayload) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: LiveStatsPayload): void => {
      callback(payload);
    };

    ipcRenderer.on(liveStatsChannel, listener);

    return () => {
      ipcRenderer.removeListener(liveStatsChannel, listener);
    };
  },
});
