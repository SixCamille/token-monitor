import assert from "node:assert/strict";
import { test } from "node:test";

import { buildLiveTokenStats } from "./liveTokenStats.js";
import type { CodexLogParseResult, CodexTokenCount, TokenUsage } from "./parseCodexLog.js";

test("groups a child active session with its parentThreadId conversation", () => {
  const activeSession = session({
    filePath: "child-a.jsonl",
    id: "child-a",
    parentThreadId: "thread-root",
    cwd: "C:\\Users\\user\\git\\token-monitor",
    totalTokens: 300,
    lastTokens: 30,
  });
  const stats = buildLiveTokenStats({
    activeFilePath: activeSession.filePath,
    activeSession,
    sessions: [
      session({ filePath: "root.jsonl", id: "thread-root", totalTokens: 100, lastTokens: 10 }),
      activeSession,
      session({
        filePath: "child-b.jsonl",
        id: "child-b",
        parentThreadId: "thread-root",
        totalTokens: 200,
        lastTokens: 20,
      }),
      session({ filePath: "other.jsonl", id: "other-thread", totalTokens: 900, lastTokens: 90 }),
    ],
    updatedAt: new Date("2026-06-11T10:00:00.000Z"),
  });

  assert.equal(stats.activeSessionId, "child-a");
  assert.equal(stats.conversationId, "thread-root");
  assert.equal(stats.projectPath, "C:\\Users\\user\\git\\token-monitor");
  assert.equal(stats.sessionTokens.totalTokens, 300);
  assert.equal(stats.lastExchangeTokens.totalTokens, 30);
  assert.equal(stats.lastExchangeContextTokens, 30);
  assert.equal(stats.lastExchangeCachedInputTokens, 0);
  assert.equal(stats.lastExchangeFreshInputTokens, 30);
  assert.equal(stats.lastExchangeModelCallCount, 1);
  assert.equal(stats.lastCallTokens.totalTokens, 30);
  assert.equal(stats.conversationTokens.totalTokens, 600);
  assert.equal(stats.sessionCount, 3);
  assert.equal(stats.updatedAt, "2026-06-11T10:00:00.000Z");
  assert.deepEqual(stats.activeSession, {
    id: "child-a",
    filePath: "child-a.jsonl",
    tokens: usage(300),
    lastCallTokens: usage(30),
  });
  assert.deepEqual(stats.conversation, {
    id: "thread-root",
    sessionCount: 3,
    tokens: usage(600),
  });
  assert.deepEqual(stats.lastExchange, {
    tokens: usage(30),
    contextTokens: 30,
    cachedInputTokens: 0,
    freshInputTokens: 30,
    modelCallCount: 1,
  });
  assert.deepEqual(stats.project, {
    path: "C:\\Users\\user\\git\\token-monitor",
  });
});

test("groups a root active session with child sessions that reference its id", () => {
  const activeSession = session({
    filePath: "root.jsonl",
    id: "thread-root",
    totalTokens: 100,
    lastTokens: 10,
  });
  const stats = buildLiveTokenStats({
    activeFilePath: activeSession.filePath,
    activeSession,
    sessions: [
      activeSession,
      session({
        filePath: "child-a.jsonl",
        id: "child-a",
        parentThreadId: "thread-root",
        totalTokens: 300,
        lastTokens: 30,
      }),
      session({ filePath: "other.jsonl", id: "other-thread", totalTokens: 900, lastTokens: 90 }),
    ],
    updatedAt: new Date("2026-06-11T11:00:00.000Z"),
  });

  assert.equal(stats.conversationId, "thread-root");
  assert.equal(stats.conversationTokens.totalTokens, 400);
  assert.equal(stats.sessionCount, 2);
});

function session(input: {
  filePath: string;
  id: string;
  parentThreadId?: string;
  cwd?: string;
  totalTokens: number;
  lastTokens: number;
}): CodexLogParseResult {
  return {
    filePath: input.filePath,
    parsedLineCount: 2,
    skippedLineCount: 0,
    sessionMeta: {
      id: input.id,
      parentThreadId: input.parentThreadId,
      cwd: input.cwd,
    },
    lastTokenCount: {
      totalTokenUsage: usage(input.totalTokens),
      lastTokenUsage: usage(input.lastTokens),
    },
    tokenCounts: [tokenCount(input.totalTokens, input.lastTokens)],
    currentTurnTokenCounts: [tokenCount(input.totalTokens, input.lastTokens)],
  };
}

function tokenCount(totalTokens: number, lastTokens: number): CodexTokenCount {
  return {
    totalTokenUsage: usage(totalTokens),
    lastTokenUsage: usage(lastTokens),
  };
}

function usage(totalTokens: number): TokenUsage {
  return {
    inputTokens: totalTokens,
    cachedInputTokens: 0,
    outputTokens: 0,
    reasoningOutputTokens: 0,
    totalTokens,
  };
}
