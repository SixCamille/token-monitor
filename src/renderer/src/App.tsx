import { useEffect, useState, type ReactElement } from "react";

import { DashboardPreview } from "./dashboard/DashboardPreview.js";
import { OverlayPreview } from "./overlay/OverlayPreview.js";
import type { LiveStatsPayload } from "./types/codexTokens.js";

const initialPayload: LiveStatsPayload = {
  data: null,
};

export function App(): ReactElement {
  const [payload, setPayload] = useState<LiveStatsPayload>(initialPayload);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    window.codexTokens
      .getLiveStats()
      .then((nextPayload) => {
        if (isMounted) {
          setPayload(nextPayload);
          setIsLoading(false);
        }
      })
      .catch((error: unknown) => {
        if (isMounted) {
          setPayload({ data: null, error: getErrorMessage(error) });
          setIsLoading(false);
        }
      });

    const unsubscribe = window.codexTokens.onLiveStatsUpdated((nextPayload) => {
      setPayload(nextPayload);
      setIsLoading(false);
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">Electron</p>
          <h1>Codex Token Monitor</h1>
        </div>
        <div className="runtime-pill">{window.codexTokens.platform}</div>
      </header>

      <section className="workspace">
        <OverlayPreview error={payload.error} isLoading={isLoading} stats={payload.data} />
        <DashboardPreview error={payload.error} isLoading={isLoading} stats={payload.data} />
      </section>
    </main>
  );
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
