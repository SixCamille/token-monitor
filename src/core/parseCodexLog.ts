import { readdir, readFile, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type TokenUsage = {
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  reasoningOutputTokens: number;
  totalTokens: number;
};

export type RateLimitWindow = {
  usedPercent: number;
  windowMinutes: number;
  resetsAt: number;
};

export type CodexRateLimits = {
  limitId?: string;
  limitName?: string | null;
  primary?: RateLimitWindow;
  secondary?: RateLimitWindow;
  credits?: unknown;
  individualLimit?: unknown;
  planType?: string;
  rateLimitReachedType?: string | null;
};

export type CodexSessionMeta = {
  id: string;
  parentThreadId?: string;
  cwd?: string;
  originator?: string;
  modelProvider?: string;
  cliVersion?: string;
};

export type CodexTokenCount = {
  timestamp?: string;
  totalTokenUsage: TokenUsage;
  lastTokenUsage: TokenUsage;
  rateLimits?: CodexRateLimits;
  planType?: string;
  modelContextWindow?: number;
};

export type CodexLogParseResult = {
  filePath: string;
  sessionMeta?: CodexSessionMeta;
  lastTokenCount?: CodexTokenCount;
  tokenCounts: CodexTokenCount[];
  currentTurnTokenCounts: CodexTokenCount[];
  parsedLineCount: number;
  skippedLineCount: number;
};

export type CodexLogScanResult = {
  rootPath: string;
  scope: "day" | "month";
  period: string;
  filesScanned: number;
  sessionsWithTokenCount: number;
  totalTokenUsage: TokenUsage;
  lastTokenUsage: TokenUsage;
  sessions: CodexLogParseResult[];
};

type JsonRecord = Record<string, unknown>;

export function getCodexHome(): string {
  return process.env.CODEX_HOME ?? path.join(os.homedir(), ".codex");
}

export function getCodexDaySessionsDir(date = new Date(), codexHome = getCodexHome()): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return path.join(resolveSessionsRoot(codexHome), year, month, day);
}

export function getCodexMonthSessionsDir(yearMonth: string, codexHome = getCodexHome()): string {
  const { year, month } = parseYearMonth(yearMonth);
  return path.join(resolveSessionsRoot(codexHome), year, month);
}

export async function listCodexLogFilesForDay(
  date = new Date(),
  codexHome = getCodexHome(),
): Promise<string[]> {
  const dayDir = getCodexDaySessionsDir(date, codexHome);

  try {
    const entries = await readdir(dayDir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".jsonl"))
      .map((entry) => path.join(dayDir, entry.name));
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      return [];
    }

    throw error;
  }
}

export async function listCodexLogFilesForMonth(
  yearMonth: string,
  codexHome = getCodexHome(),
): Promise<string[]> {
  const monthDir = getCodexMonthSessionsDir(yearMonth, codexHome);

  try {
    const dayEntries = await readdir(monthDir, { withFileTypes: true });
    const dayDirs = dayEntries
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(monthDir, entry.name));
    const dayFiles = await Promise.all(dayDirs.map(listJsonlFilesInDir));

    return dayFiles.flat();
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      return [];
    }

    throw error;
  }
}

export async function findMostRecentCodexLogFile(filePaths: string[]): Promise<string | undefined> {
  let mostRecentFile: string | undefined;
  let mostRecentMtime = Number.NEGATIVE_INFINITY;

  for (const filePath of filePaths) {
    const fileStat = await stat(filePath);
    const mtime = fileStat.mtimeMs;

    if (mtime > mostRecentMtime) {
      mostRecentFile = filePath;
      mostRecentMtime = mtime;
    }
  }

  return mostRecentFile;
}

export async function scanCodexLogsForDay(
  date = new Date(),
  codexHome = getCodexHome(),
): Promise<CodexLogScanResult> {
  const files = await listCodexLogFilesForDay(date, codexHome);
  const sessions = await parseCodexLogs(files);

  return buildScanResult({
    rootPath: codexHome,
    scope: "day",
    period: formatDatePeriod(date),
    sessions,
  });
}

export async function scanCodexLogsForMonth(
  yearMonth: string,
  codexHome = getCodexHome(),
): Promise<CodexLogScanResult> {
  const files = await listCodexLogFilesForMonth(yearMonth, codexHome);
  const sessions = await parseCodexLogs(files);

  return buildScanResult({
    rootPath: codexHome,
    scope: "month",
    period: yearMonth,
    sessions,
  });
}

export async function parseMostRecentCodexLogForDay(
  date = new Date(),
  codexHome = getCodexHome(),
): Promise<CodexLogParseResult | undefined> {
  const logFiles = await listCodexLogFilesForDay(date, codexHome);
  const mostRecentFile = await findMostRecentCodexLogFile(logFiles);

  if (!mostRecentFile) {
    return undefined;
  }

  return parseCodexLog(mostRecentFile);
}

export async function parseCodexLogs(filePaths: string[]): Promise<CodexLogParseResult[]> {
  const sessions = await Promise.all(filePaths.map(parseCodexLog));

  return sessions.sort((first, second) => first.filePath.localeCompare(second.filePath));
}

export async function parseCodexLog(filePath: string): Promise<CodexLogParseResult> {
  const content = await readFile(filePath, "utf8");
  return parseCodexLogContent(content, filePath);
}

export function buildScanResult(input: {
  rootPath: string;
  scope: "day" | "month";
  period: string;
  sessions: CodexLogParseResult[];
}): CodexLogScanResult {
  const sessionsWithTokenCount = input.sessions.filter((session) => session.lastTokenCount);

  return {
    rootPath: input.rootPath,
    scope: input.scope,
    period: input.period,
    filesScanned: input.sessions.length,
    sessionsWithTokenCount: sessionsWithTokenCount.length,
    totalTokenUsage: sumTokenUsage(
      sessionsWithTokenCount.map((session) => session.lastTokenCount?.totalTokenUsage),
    ),
    lastTokenUsage: sumTokenUsage(
      sessionsWithTokenCount.map((session) => session.lastTokenCount?.lastTokenUsage),
    ),
    sessions: input.sessions,
  };
}

export function parseCodexLogContent(content: string, filePath = ""): CodexLogParseResult {
  let sessionMeta: CodexSessionMeta | undefined;
  let lastTokenCount: CodexTokenCount | undefined;
  const tokenCounts: CodexTokenCount[] = [];
  let currentTurnTokenCounts: CodexTokenCount[] = [];
  let parsedLineCount = 0;
  let skippedLineCount = 0;

  for (const line of content.split(/\r?\n/)) {
    const trimmedLine = line.trim();

    if (!trimmedLine) {
      continue;
    }

    const event = parseJsonLine(trimmedLine);
    if (!event) {
      skippedLineCount += 1;
      continue;
    }

    parsedLineCount += 1;

    if (event.type === "session_meta") {
      sessionMeta = parseSessionMeta(event.payload);
      continue;
    }

    if (isUserMessageEvent(event)) {
      currentTurnTokenCounts = [];
    }

    const tokenCount = parseTokenCountEvent(event);
    if (tokenCount) {
      lastTokenCount = tokenCount;
      tokenCounts.push(tokenCount);
      currentTurnTokenCounts.push(tokenCount);
    }
  }

  return {
    filePath,
    sessionMeta,
    lastTokenCount,
    tokenCounts,
    currentTurnTokenCounts,
    parsedLineCount,
    skippedLineCount,
  };
}

function parseJsonLine(line: string): JsonRecord | undefined {
  try {
    const parsed = JSON.parse(line);
    return isRecord(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

async function listJsonlFilesInDir(dirPath: string): Promise<string[]> {
  const entries = await readdir(dirPath, { withFileTypes: true });

  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".jsonl"))
    .map((entry) => path.join(dirPath, entry.name));
}

function sumTokenUsage(values: Array<TokenUsage | undefined>): TokenUsage {
  return values.reduce<TokenUsage>(
    (total, value) => ({
      inputTokens: total.inputTokens + (value?.inputTokens ?? 0),
      cachedInputTokens: total.cachedInputTokens + (value?.cachedInputTokens ?? 0),
      outputTokens: total.outputTokens + (value?.outputTokens ?? 0),
      reasoningOutputTokens: total.reasoningOutputTokens + (value?.reasoningOutputTokens ?? 0),
      totalTokens: total.totalTokens + (value?.totalTokens ?? 0),
    }),
    {
      inputTokens: 0,
      cachedInputTokens: 0,
      outputTokens: 0,
      reasoningOutputTokens: 0,
      totalTokens: 0,
    },
  );
}

function resolveSessionsRoot(codexHome: string): string {
  return path.basename(codexHome) === "sessions" ? codexHome : path.join(codexHome, "sessions");
}

function parseYearMonth(yearMonth: string): { year: string; month: string } {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth);

  if (!match) {
    throw new Error(`Invalid month "${yearMonth}". Expected YYYY-MM.`);
  }

  return {
    year: match[1] ?? "",
    month: match[2] ?? "",
  };
}

function formatDatePeriod(date: Date): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function parseSessionMeta(payload: unknown): CodexSessionMeta | undefined {
  if (!isRecord(payload) || typeof payload.id !== "string") {
    return undefined;
  }

  return {
    id: payload.id,
    parentThreadId: readOptionalString(payload.parent_thread_id),
    cwd: readOptionalString(payload.cwd),
    originator: readOptionalString(payload.originator),
    modelProvider: readOptionalString(payload.model_provider),
    cliVersion: readOptionalString(payload.cli_version),
  };
}

function parseTokenCountEvent(event: JsonRecord): CodexTokenCount | undefined {
  const payload = isRecord(event.payload) ? event.payload : undefined;
  const tokenPayload = payload?.type === "token_count" ? payload : event;
  const info = isRecord(tokenPayload.info) ? tokenPayload.info : undefined;
  const totalTokenUsage = parseTokenUsage(info?.total_token_usage);
  const lastTokenUsage = parseTokenUsage(info?.last_token_usage);

  if (!totalTokenUsage || !lastTokenUsage) {
    return undefined;
  }

  const rateLimits = parseRateLimits(tokenPayload.rate_limits);

  return {
    timestamp: readOptionalString(event.timestamp),
    totalTokenUsage,
    lastTokenUsage,
    rateLimits,
    planType: rateLimits?.planType,
    modelContextWindow: readOptionalNumber(info?.model_context_window),
  };
}

function isUserMessageEvent(event: JsonRecord): boolean {
  const payload = isRecord(event.payload) ? event.payload : undefined;

  if (event.type === "event_msg" && payload?.type === "user_message") {
    return true;
  }

  return event.type === "response_item" && payload?.type === "message" && payload.role === "user";
}

function parseTokenUsage(value: unknown): TokenUsage | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  return {
    inputTokens: readNumber(value.input_tokens),
    cachedInputTokens: readNumber(value.cached_input_tokens),
    outputTokens: readNumber(value.output_tokens),
    reasoningOutputTokens: readNumber(value.reasoning_output_tokens),
    totalTokens: readNumber(value.total_tokens),
  };
}

function parseRateLimits(value: unknown): CodexRateLimits | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  return {
    limitId: readOptionalString(value.limit_id),
    limitName: readOptionalString(value.limit_name),
    primary: parseRateLimitWindow(value.primary),
    secondary: parseRateLimitWindow(value.secondary),
    credits: value.credits,
    individualLimit: value.individual_limit,
    planType: readOptionalString(value.plan_type),
    rateLimitReachedType: readOptionalString(value.rate_limit_reached_type),
  };
}

function parseRateLimitWindow(value: unknown): RateLimitWindow | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  return {
    usedPercent: readNumber(value.used_percent),
    windowMinutes: readNumber(value.window_minutes),
    resetsAt: readNumber(value.resets_at),
  };
}

function readNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function readOptionalNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}
