import type { LiveTokenStats } from "../../../core/liveTokenStats.js";

export type LiveStatsPayload = {
  data: LiveTokenStats | null;
  error?: string;
};

declare global {
  interface Window {
    codexTokens: {
      appVersion: string;
      platform: string;
      getLiveStats: () => Promise<LiveStatsPayload>;
      onLiveStatsUpdated: (callback: (payload: LiveStatsPayload) => void) => () => void;
    };
  }
}
