import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { URL } from "node:url";

import {
  getCodexHome,
  scanCodexLogsForDay,
  scanCodexLogsForMonth,
} from "../core/parseCodexLog.js";
import { getLiveTokenStats } from "../core/liveTokenStats.js";

const defaultPort = 3874;

async function main(): Promise<void> {
  const port = Number(process.env.PORT ?? defaultPort);
  const rootPath = process.env.CODEX_HOME ?? getCodexHome();

  const server = createServer(async (request, response) => {
    await handleRequest(request, response, rootPath);
  });

  server.listen(port, "127.0.0.1", () => {
    console.log(`Codex token monitor: http://127.0.0.1:${port}`);
  });
}

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
  rootPath: string,
): Promise<void> {
  const requestUrl = new URL(request.url ?? "/", "http://127.0.0.1");

  if (requestUrl.pathname === "/") {
    sendHtml(response, renderPage());
    return;
  }

  if (requestUrl.pathname === "/api/live") {
    try {
      const stats = await getLiveTokenStats(new Date(), rootPath);
      sendJson(response, { ok: true, data: stats ?? null });
    } catch (error) {
      sendJson(response, { ok: false, error: getErrorMessage(error) }, 500);
    }
    return;
  }

  if (requestUrl.pathname === "/api/day") {
    try {
      const date = parseDateParam(requestUrl.searchParams.get("date"));
      const stats = await scanCodexLogsForDay(date, rootPath);
      sendJson(response, { ok: true, data: stats });
    } catch (error) {
      sendJson(response, { ok: false, error: getErrorMessage(error) }, 400);
    }
    return;
  }

  if (requestUrl.pathname === "/api/month") {
    try {
      const month = parseMonthParam(requestUrl.searchParams.get("month"));
      const stats = await scanCodexLogsForMonth(month, rootPath);
      sendJson(response, { ok: true, data: stats });
    } catch (error) {
      sendJson(response, { ok: false, error: getErrorMessage(error) }, 400);
    }
    return;
  }

  response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  response.end("Not found");
}

function sendHtml(response: ServerResponse, html: string): void {
  response.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(html);
}

function sendJson(response: ServerResponse, value: unknown, status = 200): void {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(value));
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function parseDateParam(value: string | null): Date {
  const dateString = value ?? formatDateInput(new Date());
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);

  if (!match) {
    throw new Error(`Invalid date "${dateString}". Expected YYYY-MM-DD.`);
  }

  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function parseMonthParam(value: string | null): string {
  const monthString = value ?? formatMonthInput(new Date());

  if (!/^\d{4}-\d{2}$/.test(monthString)) {
    throw new Error(`Invalid month "${monthString}". Expected YYYY-MM.`);
  }

  return monthString;
}

function formatDateInput(date: Date): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatMonthInput(date: Date): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");

  return `${year}-${month}`;
}

function renderPage(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Codex Token Monitor</title>
    <style>
      :root {
        color-scheme: dark;
        font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #111315;
        color: #f5f2ea;
        --muted: #aaa59a;
        --panel: rgba(28, 31, 34, 0.88);
        --line: rgba(245, 242, 234, 0.14);
        --accent: #66c2a5;
        --warn: #e5a15f;
        --bad: #ffb0a2;
      }

      * {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        min-height: 100vh;
        background: #111315;
      }

      main {
        width: min(1120px, calc(100vw - 28px));
        margin: 0 auto;
        padding: 20px 0;
        display: grid;
        gap: 16px;
      }

      header {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        align-items: center;
      }

      h1 {
        margin: 0;
        font-size: 24px;
        font-weight: 720;
        letter-spacing: 0;
      }

      button,
      input {
        font: inherit;
      }

      button {
        border: 1px solid var(--line);
        background: rgba(255, 255, 255, 0.05);
        color: inherit;
        border-radius: 8px;
        padding: 9px 12px;
        cursor: pointer;
      }

      button[aria-pressed="true"] {
        border-color: rgba(102, 194, 165, 0.72);
        background: rgba(102, 194, 165, 0.16);
      }

      input {
        min-width: 0;
        border: 1px solid var(--line);
        background: rgba(255, 255, 255, 0.06);
        color: inherit;
        border-radius: 8px;
        padding: 8px 10px;
      }

      .status {
        color: var(--accent);
        font-size: 14px;
        text-align: right;
      }

      .toolbar {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        align-items: center;
      }

      .tabs,
      .filters {
        display: flex;
        gap: 8px;
        align-items: center;
        flex-wrap: wrap;
      }

      .panel {
        border: 1px solid var(--line);
        background: var(--panel);
        border-radius: 8px;
        padding: 18px;
      }

      .view {
        display: none;
      }

      .view.active {
        display: grid;
        gap: 16px;
      }

      .grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 12px;
      }

      .metric {
        min-height: 104px;
        display: grid;
        align-content: space-between;
        gap: 12px;
        border: 1px solid var(--line);
        border-radius: 8px;
        padding: 14px;
        background: rgba(255, 255, 255, 0.045);
      }

      .label {
        color: var(--muted);
        font-size: 13px;
      }

      .value {
        font-size: 34px;
        font-weight: 760;
        line-height: 1;
        overflow-wrap: anywhere;
      }

      .details {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
      }

      dl {
        display: grid;
        grid-template-columns: max-content minmax(0, 1fr);
        gap: 10px 14px;
        margin: 0;
      }

      dt {
        color: var(--muted);
      }

      dd {
        margin: 0;
        min-width: 0;
        overflow-wrap: anywhere;
      }

      .bar {
        height: 8px;
        overflow: hidden;
        border-radius: 999px;
        background: rgba(245, 242, 234, 0.13);
        margin-top: 10px;
      }

      .bar span {
        display: block;
        height: 100%;
        width: 0%;
        background: var(--warn);
      }

      .compact-shell {
        width: min(320px, 100%);
        border: 1px solid var(--line);
        background: rgba(23, 25, 28, 0.94);
        border-radius: 8px;
        padding: 14px;
        display: grid;
        gap: 12px;
      }

      .compact-top {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        align-items: start;
      }

      .compact-title {
        font-size: 13px;
        color: var(--muted);
      }

      .compact-total {
        font-size: 32px;
        font-weight: 780;
        line-height: 1;
      }

      .mini-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }

      .mini {
        border-top: 1px solid var(--line);
        padding-top: 8px;
        min-width: 0;
      }

      .table {
        width: 100%;
        border-collapse: collapse;
      }

      .table th,
      .table td {
        padding: 10px 8px;
        border-bottom: 1px solid var(--line);
        text-align: left;
        vertical-align: top;
      }

      .table th {
        color: var(--muted);
        font-size: 13px;
        font-weight: 600;
      }

      .table td {
        overflow-wrap: anywhere;
      }

      .muted {
        color: var(--muted);
      }

      .empty {
        border: 1px dashed var(--line);
        border-radius: 8px;
        padding: 18px;
        color: var(--muted);
      }

      .error {
        color: var(--bad);
      }

      @media (max-width: 760px) {
        header,
        .toolbar,
        .details {
          grid-template-columns: 1fr;
          display: grid;
          justify-items: stretch;
        }

        .status {
          text-align: left;
        }

        .grid {
          grid-template-columns: 1fr 1fr;
        }

        .value {
          font-size: 28px;
        }
      }
    </style>
  </head>
  <body>
    <main>
      <header>
        <div>
          <h1>Codex Token Monitor</h1>
          <div class="label">Local JSONL preview</div>
        </div>
        <div class="status" id="status">Connecting...</div>
      </header>

      <nav class="toolbar" aria-label="Preview mode">
        <div class="tabs">
          <button id="compactTab" type="button" aria-pressed="true">Compact</button>
          <button id="dashboardTab" type="button" aria-pressed="false">Dashboard</button>
        </div>
        <div class="filters">
          <input id="dayInput" type="date" aria-label="Day">
          <input id="monthInput" type="month" aria-label="Month">
          <button id="refreshButton" type="button">Refresh</button>
        </div>
      </nav>

      <section id="compactView" class="view active" aria-label="Compact preview">
        <div class="compact-shell">
          <div class="compact-top">
            <div>
              <div class="compact-title">Conversation</div>
              <div class="compact-total" id="compactConversationTokens">--</div>
            </div>
            <div class="status" id="compactUpdated">--</div>
          </div>
          <div class="mini-grid">
            <div class="mini">
              <div class="label">Last exchange</div>
              <div class="value" id="compactExchangeTokens">--</div>
            </div>
            <div class="mini">
              <div class="label">Context sent</div>
              <div class="value" id="compactContextTokens">--</div>
            </div>
          </div>
          <div class="mini-grid">
            <div class="mini">
              <div class="label">Fresh context</div>
              <div class="value" id="compactFreshContextTokens">--</div>
            </div>
            <div class="mini">
              <div class="label">Cache</div>
              <div class="value" id="compactCachedContextTokens">--</div>
            </div>
          </div>
          <div>
            <div class="label">Quota 5h</div>
            <div class="bar"><span id="compactQuota5hBar"></span></div>
          </div>
          <div>
            <div class="label">Quota 7d</div>
            <div class="bar"><span id="compactQuota7dBar"></span></div>
          </div>
          <div class="muted" id="compactProject">--</div>
        </div>
        <div class="empty" id="compactEmpty" hidden>Aucune session Codex aujourd'hui.</div>
      </section>

      <section id="dashboardView" class="view" aria-label="Dashboard preview">
        <section class="panel grid">
          <div class="metric">
            <div class="label">Today</div>
            <div class="value" id="dayTokens">--</div>
          </div>
          <div class="metric">
            <div class="label">This month</div>
            <div class="value" id="monthTokens">--</div>
          </div>
          <div class="metric">
            <div class="label">Day logs</div>
            <div class="value" id="dayLogs">--</div>
          </div>
          <div class="metric">
            <div class="label">Month logs</div>
            <div class="value" id="monthLogs">--</div>
          </div>
        </section>

        <section class="panel details">
          <div>
            <dl>
              <dt>Project</dt>
              <dd id="projectPath">--</dd>
              <dt>Active run</dt>
              <dd id="sessionId">--</dd>
              <dt>Conversation</dt>
              <dd id="conversationId">--</dd>
              <dt>Plan</dt>
              <dd id="planType">--</dd>
            </dl>
          </div>
          <div>
            <div class="label">Quota 5h</div>
            <div class="value" id="quota5h">--</div>
            <div class="bar"><span id="quota5hBar"></span></div>
            <div style="height: 18px"></div>
            <div class="label">Quota 7d</div>
            <div class="value" id="quota7d">--</div>
            <div class="bar"><span id="quota7dBar"></span></div>
          </div>
        </section>

        <section class="panel">
          <table class="table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Logs</th>
                <th>Total</th>
                <th>Last exchanges</th>
              </tr>
            </thead>
            <tbody id="projectRows"></tbody>
          </table>
          <div class="empty" id="dashboardEmpty" hidden>No logs for the selected period.</div>
          <div class="empty error" id="dashboardError" hidden></div>
        </section>
      </section>
    </main>

    <script>
      const today = new Date();
      const nodes = {
        status: document.getElementById("status"),
        compactTab: document.getElementById("compactTab"),
        dashboardTab: document.getElementById("dashboardTab"),
        compactView: document.getElementById("compactView"),
        dashboardView: document.getElementById("dashboardView"),
        dayInput: document.getElementById("dayInput"),
        monthInput: document.getElementById("monthInput"),
        refreshButton: document.getElementById("refreshButton"),
        compactConversationTokens: document.getElementById("compactConversationTokens"),
        compactExchangeTokens: document.getElementById("compactExchangeTokens"),
        compactContextTokens: document.getElementById("compactContextTokens"),
        compactFreshContextTokens: document.getElementById("compactFreshContextTokens"),
        compactCachedContextTokens: document.getElementById("compactCachedContextTokens"),
        compactQuota5hBar: document.getElementById("compactQuota5hBar"),
        compactQuota7dBar: document.getElementById("compactQuota7dBar"),
        compactUpdated: document.getElementById("compactUpdated"),
        compactProject: document.getElementById("compactProject"),
        compactEmpty: document.getElementById("compactEmpty"),
        dayTokens: document.getElementById("dayTokens"),
        monthTokens: document.getElementById("monthTokens"),
        dayLogs: document.getElementById("dayLogs"),
        monthLogs: document.getElementById("monthLogs"),
        projectRows: document.getElementById("projectRows"),
        projectPath: document.getElementById("projectPath"),
        sessionId: document.getElementById("sessionId"),
        conversationId: document.getElementById("conversationId"),
        planType: document.getElementById("planType"),
        quota5h: document.getElementById("quota5h"),
        quota7d: document.getElementById("quota7d"),
        quota5hBar: document.getElementById("quota5hBar"),
        quota7dBar: document.getElementById("quota7dBar"),
        dashboardEmpty: document.getElementById("dashboardEmpty"),
        dashboardError: document.getElementById("dashboardError"),
      };

      nodes.dayInput.value = formatDateInput(today);
      nodes.monthInput.value = formatMonthInput(today);

      function formatDateInput(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        return year + "-" + month + "-" + day;
      }

      function formatMonthInput(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        return year + "-" + month;
      }

      function formatTokens(value) {
        if (!Number.isFinite(value)) return "--";
        if (value >= 1000000) return (value / 1000000).toFixed(2) + "M";
        if (value >= 1000) return (value / 1000).toFixed(1) + "k";
        return String(value);
      }

      function formatPercent(value) {
        return Number.isFinite(value) ? value.toFixed(0) + "%" : "--";
      }

      function setQuota(node, bar, value) {
        node.textContent = formatPercent(value);
        bar.style.width = Math.max(0, Math.min(100, value || 0)) + "%";
      }

      function setBar(bar, value) {
        bar.style.width = Math.max(0, Math.min(100, value || 0)) + "%";
      }

      function setMode(mode) {
        const isCompact = mode === "compact";
        nodes.compactTab.setAttribute("aria-pressed", String(isCompact));
        nodes.dashboardTab.setAttribute("aria-pressed", String(!isCompact));
        nodes.compactView.classList.toggle("active", isCompact);
        nodes.dashboardView.classList.toggle("active", !isCompact);
      }

      async function fetchJson(path) {
        const response = await fetch(path, { cache: "no-store" });
        const payload = await response.json();

        if (!payload.ok) throw new Error(payload.error || "Unknown error");
        return payload.data;
      }

      async function refreshLive() {
        const stats = await fetchJson("/api/live");

        if (!stats) {
          nodes.compactEmpty.hidden = false;
          nodes.compactConversationTokens.textContent = "--";
          nodes.compactExchangeTokens.textContent = "--";
          nodes.compactContextTokens.textContent = "--";
          nodes.compactFreshContextTokens.textContent = "--";
          nodes.compactCachedContextTokens.textContent = "--";
          nodes.compactUpdated.textContent = "--";
          nodes.compactProject.textContent = "--";
          setBar(nodes.compactQuota5hBar, 0);
          setBar(nodes.compactQuota7dBar, 0);
          nodes.status.textContent = "Aucune session Codex aujourd'hui";
          return;
        }

        nodes.compactEmpty.hidden = true;
        nodes.compactConversationTokens.textContent = formatTokens(stats.conversationTokens.totalTokens);
        nodes.compactExchangeTokens.textContent = formatTokens(stats.lastExchangeTokens.totalTokens);
        nodes.compactContextTokens.textContent = formatTokens(stats.lastExchangeContextTokens);
        nodes.compactFreshContextTokens.textContent = formatTokens(stats.lastExchangeFreshInputTokens);
        nodes.compactCachedContextTokens.textContent = formatTokens(stats.lastExchangeCachedInputTokens);
        nodes.compactUpdated.textContent = new Date(stats.updatedAt).toLocaleTimeString();
        nodes.compactProject.textContent = stats.projectPath || "--";
        setBar(nodes.compactQuota5hBar, stats.quota5hPercent);
        setBar(nodes.compactQuota7dBar, stats.quota7dPercent);

        nodes.projectPath.textContent = stats.projectPath || "--";
        nodes.sessionId.textContent = stats.activeSessionId || "--";
        nodes.conversationId.textContent = stats.conversationId || "--";
        nodes.planType.textContent = stats.planType || "--";
        setQuota(nodes.quota5h, nodes.quota5hBar, stats.quota5hPercent);
        setQuota(nodes.quota7d, nodes.quota7dBar, stats.quota7dPercent);
        nodes.status.textContent = "Updated " + new Date(stats.updatedAt).toLocaleTimeString();
      }

      async function refreshDashboard() {
        const day = nodes.dayInput.value || formatDateInput(new Date());
        const month = nodes.monthInput.value || formatMonthInput(new Date());
        const dayStats = await fetchJson("/api/day?date=" + encodeURIComponent(day));
        const monthStats = await fetchJson("/api/month?month=" + encodeURIComponent(month));

        nodes.dayTokens.textContent = formatTokens(dayStats.totalTokenUsage.totalTokens);
        nodes.monthTokens.textContent = formatTokens(monthStats.totalTokenUsage.totalTokens);
        nodes.dayLogs.textContent = String(dayStats.sessionsWithTokenCount);
        nodes.monthLogs.textContent = String(monthStats.sessionsWithTokenCount);
        renderProjectRows(monthStats.sessions);
      }

      function renderProjectRows(sessions) {
        const projects = new Map();

        for (const session of sessions) {
          const project = session.sessionMeta?.cwd || "(unknown)";
          const total = session.lastTokenCount?.totalTokenUsage?.totalTokens || 0;
          const last = session.lastTokenCount?.lastTokenUsage?.totalTokens || 0;
          const current = projects.get(project) || { project, sessions: 0, total: 0, last: 0 };
          current.sessions += 1;
          current.total += total;
          current.last += last;
          projects.set(project, current);
        }

        const rows = Array.from(projects.values()).sort((first, second) => second.total - first.total);
        nodes.dashboardEmpty.hidden = rows.length > 0;
        nodes.projectRows.innerHTML = "";

        for (const row of rows.slice(0, 8)) {
          const tr = document.createElement("tr");
          tr.innerHTML =
            "<td></td><td></td><td></td><td></td>";
          tr.children[0].textContent = row.project;
          tr.children[1].textContent = String(row.sessions);
          tr.children[2].textContent = formatTokens(row.total);
          tr.children[3].textContent = formatTokens(row.last);
          nodes.projectRows.appendChild(tr);
        }
      }

      async function refresh() {
        nodes.status.className = "status";
        nodes.status.textContent = "Refreshing...";
        nodes.dashboardError.hidden = true;

        try {
          await Promise.all([refreshLive(), refreshDashboard()]);
        } catch (error) {
          nodes.status.className = "status error";
          nodes.status.textContent = error.message;
          nodes.dashboardError.hidden = false;
          nodes.dashboardError.textContent = error.message;
        }
      }

      async function refreshLiveSafely() {
        try {
          await refreshLive();
        } catch (error) {
          nodes.status.className = "status error";
          nodes.status.textContent = error.message;
          nodes.dashboardError.hidden = false;
          nodes.dashboardError.textContent = error.message;
        }
      }

      nodes.compactTab.addEventListener("click", () => setMode("compact"));
      nodes.dashboardTab.addEventListener("click", () => setMode("dashboard"));
      nodes.refreshButton.addEventListener("click", refresh);
      nodes.dayInput.addEventListener("change", refresh);
      nodes.monthInput.addEventListener("change", refresh);

      refresh();
      setInterval(refreshLiveSafely, 2000);
    </script>
  </body>
</html>`;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
