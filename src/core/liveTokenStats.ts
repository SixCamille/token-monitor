import {
  findMostRecentCodexLogFile,
  getCodexHome,
  listCodexLogFilesForDay,
  parseCodexLogs,
  type CodexLogParseResult,
  type TokenUsage,
} from "./parseCodexLog.js";

export type LiveActiveSessionStats = {
  id?: string;
  filePath: string;
  tokens: TokenUsage;
  lastCallTokens: TokenUsage;
};

export type LiveConversationStats = {
  id?: string;
  sessionCount: number;
  tokens: TokenUsage;
};

export type LiveExchangeStats = {
  tokens: TokenUsage;
  contextTokens: number;
  cachedInputTokens: number;
  freshInputTokens: number;
  modelCallCount: number;
};

export type LiveQuotaStats = {
  quota5hPercent?: number;
  quota7dPercent?: number;
  planType?: string;
};

export type LiveProjectStats = {
  path?: string;
};

export type LiveTokenStats = {
  activeFilePath: string;
  activeSessionId?: string;
  conversationId?: string;
  projectPath?: string;
  sessionTokens: TokenUsage;
  conversationTokens: TokenUsage;
  lastExchangeTokens: TokenUsage;
  lastExchangeContextTokens: number;
  lastExchangeCachedInputTokens: number;
  lastExchangeFreshInputTokens: number;
  lastExchangeModelCallCount: number;
  lastCallTokens: TokenUsage;
  quota5hPercent?: number;
  quota7dPercent?: number;
  planType?: string;
  sessionCount: number;
  activeSession: LiveActiveSessionStats;
  conversation: LiveConversationStats;
  lastExchange: LiveExchangeStats;
  quota: LiveQuotaStats;
  project: LiveProjectStats;
  updatedAt: string;
};

export async function getLiveTokenStats(
  date = new Date(),
  codexHome = getCodexHome(),
): Promise<LiveTokenStats | undefined> {
  const files = await listCodexLogFilesForDay(date, codexHome);
  const activeFilePath = await findMostRecentCodexLogFile(files);

  if (!activeFilePath) {
    return undefined;
  }

  const sessions = await parseCodexLogs(files);
  const activeSession = sessions.find((session) => session.filePath === activeFilePath);

  if (!activeSession) {
    return undefined;
  }

  return buildLiveTokenStats({
    activeFilePath,
    activeSession,
    sessions,
    updatedAt: new Date(),
  });
}

export function buildLiveTokenStats(input: {
  activeFilePath: string;
  activeSession: CodexLogParseResult;
  sessions: CodexLogParseResult[];
  updatedAt?: Date;
}): LiveTokenStats {
  const sessionTokens = input.activeSession.lastTokenCount?.totalTokenUsage ?? emptyTokenUsage();
  const lastCallTokens = input.activeSession.lastTokenCount?.lastTokenUsage ?? emptyTokenUsage();
  const lastExchange = buildLastExchangeStats(input.activeSession.currentTurnTokenCounts);
  const conversationId = getConversationId(input.activeSession);
  const conversationSessions = conversationId
    ? input.sessions.filter((session) => getConversationId(session) === conversationId)
    : [input.activeSession];
  const conversationTokens = sumSessionTokens(conversationSessions);
  const quota: LiveQuotaStats = {
    quota5hPercent: input.activeSession.lastTokenCount?.rateLimits?.primary?.usedPercent,
    quota7dPercent: input.activeSession.lastTokenCount?.rateLimits?.secondary?.usedPercent,
    planType: input.activeSession.lastTokenCount?.planType,
  };
  const project: LiveProjectStats = {
    path: input.activeSession.sessionMeta?.cwd,
  };
  const activeSession: LiveActiveSessionStats = {
    id: input.activeSession.sessionMeta?.id,
    filePath: input.activeFilePath,
    tokens: sessionTokens,
    lastCallTokens,
  };
  const conversation: LiveConversationStats = {
    id: conversationId,
    sessionCount: conversationSessions.length,
    tokens: conversationTokens,
  };

  return {
    activeFilePath: input.activeFilePath,
    activeSessionId: activeSession.id,
    conversationId: conversation.id,
    projectPath: project.path,
    sessionTokens,
    conversationTokens,
    lastExchangeTokens: lastExchange.tokens,
    lastExchangeContextTokens: lastExchange.contextTokens,
    lastExchangeCachedInputTokens: lastExchange.cachedInputTokens,
    lastExchangeFreshInputTokens: lastExchange.freshInputTokens,
    lastExchangeModelCallCount: lastExchange.modelCallCount,
    lastCallTokens,
    quota5hPercent: quota.quota5hPercent,
    quota7dPercent: quota.quota7dPercent,
    planType: quota.planType,
    sessionCount: conversation.sessionCount,
    activeSession,
    conversation,
    lastExchange,
    quota,
    project,
    updatedAt: (input.updatedAt ?? new Date()).toISOString(),
  };
}

function getConversationId(session: CodexLogParseResult): string | undefined {
  return session.sessionMeta?.parentThreadId ?? session.sessionMeta?.id;
}

function sumSessionTokens(sessions: CodexLogParseResult[]): TokenUsage {
  return sessions.reduce<TokenUsage>(
    (total, session) => addTokenUsage(total, session.lastTokenCount?.totalTokenUsage),
    emptyTokenUsage(),
  );
}

function buildLastExchangeStats(tokenCounts: CodexLogParseResult["currentTurnTokenCounts"]): LiveExchangeStats {
  const tokens = tokenCounts.reduce<TokenUsage>(
    (total, tokenCount) => addTokenUsage(total, tokenCount.lastTokenUsage),
    emptyTokenUsage(),
  );

  return {
    tokens,
    contextTokens: tokens.inputTokens,
    cachedInputTokens: tokens.cachedInputTokens,
    freshInputTokens: Math.max(0, tokens.inputTokens - tokens.cachedInputTokens),
    modelCallCount: tokenCounts.length,
  };
}

function addTokenUsage(total: TokenUsage, value: TokenUsage | undefined): TokenUsage {
  return {
    inputTokens: total.inputTokens + (value?.inputTokens ?? 0),
    cachedInputTokens: total.cachedInputTokens + (value?.cachedInputTokens ?? 0),
    outputTokens: total.outputTokens + (value?.outputTokens ?? 0),
    reasoningOutputTokens: total.reasoningOutputTokens + (value?.reasoningOutputTokens ?? 0),
    totalTokens: total.totalTokens + (value?.totalTokens ?? 0),
  };
}

function emptyTokenUsage(): TokenUsage {
  return {
    inputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    reasoningOutputTokens: 0,
    totalTokens: 0,
  };
}
