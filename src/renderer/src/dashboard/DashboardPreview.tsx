import type { ReactElement } from "react";

import type { LiveTokenStats } from "../../../core/liveTokenStats.js";

type DashboardPreviewProps = {
  error?: string;
  isLoading: boolean;
  stats: LiveTokenStats | null;
};

export function DashboardPreview({ error, isLoading, stats }: DashboardPreviewProps): ReactElement {
  const metrics = [
    { label: "Conversation", value: formatTokens(stats?.conversationTokens.totalTokens) },
    { label: "Session", value: formatTokens(stats?.sessionTokens.totalTokens) },
    { label: "Dernier echange", value: formatTokens(stats?.lastExchangeTokens.totalTokens) },
    { label: "Appels modele", value: formatNumber(stats?.lastExchangeModelCallCount) },
  ];

  return (
    <section className="dashboard-preview" aria-label="Dashboard">
      <div className="section-title">
        <p className="eyebrow">Dashboard</p>
        <h2>Statistiques</h2>
      </div>

      <div className="metric-grid">
        {metrics.map((metric) => (
          <article className="metric-tile" key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
          </article>
        ))}
      </div>

      <div className="table-shell">
        <div className="table-row table-head">
          <span>Projet</span>
          <span>Total</span>
          <span>Dernier appel</span>
        </div>
        {stats ? (
          <div className="table-row">
            <span>{stats.projectPath ?? "(projet inconnu)"}</span>
            <span>{formatTokens(stats.conversationTokens.totalTokens)}</span>
            <span>{formatTokens(stats.lastCallTokens.totalTokens)}</span>
          </div>
        ) : (
          <div className="table-row empty-row">
            <span>{getEmptyText(error, isLoading)}</span>
            <span>--</span>
            <span>--</span>
          </div>
        )}
        {stats ? (
          <div className="table-row detail-row">
            <span>{stats.conversationId ?? "(conversation inconnue)"}</span>
            <span>{formatPercent(stats.quota5hPercent)}</span>
            <span>{formatPercent(stats.quota7dPercent)}</span>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function getEmptyText(error: string | undefined, isLoading: boolean): string {
  if (error) return error;
  if (isLoading) return "Chargement des donnees...";
  return "Aucune session Codex aujourd'hui.";
}

function formatTokens(value: number | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "--";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return String(value);
}

function formatNumber(value: number | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? String(value) : "--";
}

function formatPercent(value: number | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? `${value.toFixed(0)}%` : "--";
}
