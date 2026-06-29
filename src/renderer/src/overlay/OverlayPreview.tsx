import type { ReactElement } from "react";

import type { LiveTokenStats } from "../../../core/liveTokenStats.js";

type OverlayPreviewProps = {
  error?: string;
  isLoading: boolean;
  stats: LiveTokenStats | null;
};

export function OverlayPreview({ error, isLoading, stats }: OverlayPreviewProps): ReactElement {
  const rows = [
    { label: "Conversation", value: formatTokens(stats?.conversationTokens.totalTokens) },
    { label: "Session", value: formatTokens(stats?.sessionTokens.totalTokens) },
    { label: "Dernier appel", value: formatTokens(stats?.lastCallTokens.totalTokens) },
    { label: "Contexte", value: formatTokens(stats?.lastExchangeContextTokens) },
  ];

  return (
    <section className="overlay-preview" aria-label="Overlay compact">
      <div className="overlay-top">
        <div>
          <p className="eyebrow">Overlay</p>
          <h2>Compact</h2>
        </div>
        <span className="status-dot" aria-label={getStatusLabel(error, isLoading, stats)} />
      </div>

      <div className="overlay-total">
        <span>{formatTokens(stats?.conversationTokens.totalTokens)}</span>
        <small>tokens</small>
      </div>

      <div className="overlay-grid">
        {rows.map((row) => (
          <div className="mini-stat" key={row.label}>
            <span>{row.label}</span>
            <strong>{row.value}</strong>
          </div>
        ))}
      </div>

      <div className="quota-row">
        <span>5h</span>
        <div className="quota-bar">
          <span style={{ width: formatBarWidth(stats?.quota5hPercent) }} />
        </div>
      </div>
      <div className="quota-row">
        <span>7j</span>
        <div className="quota-bar">
          <span style={{ width: formatBarWidth(stats?.quota7dPercent) }} />
        </div>
      </div>
      <p className={error ? "status-text error-text" : "status-text"}>
        {getStatusText(error, isLoading, stats)}
      </p>
    </section>
  );
}

function getStatusLabel(error: string | undefined, isLoading: boolean, stats: LiveTokenStats | null): string {
  if (error) return "Erreur";
  if (isLoading) return "Chargement";
  return stats ? "Pret" : "Aucune session";
}

function getStatusText(error: string | undefined, isLoading: boolean, stats: LiveTokenStats | null): string {
  if (error) return error;
  if (isLoading) return "Chargement des stats...";
  if (!stats) return "Aucune session Codex aujourd'hui.";
  return `Mis a jour ${new Date(stats.updatedAt).toLocaleTimeString()}`;
}

function formatTokens(value: number | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "--";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return String(value);
}

function formatBarWidth(value: number | undefined): string {
  const percent = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return `${Math.max(0, Math.min(100, percent))}%`;
}
