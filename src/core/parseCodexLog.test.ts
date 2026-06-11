import assert from "node:assert/strict";
import { test } from "node:test";

import { buildScanResult, parseCodexLogContent } from "./parseCodexLog.js";

test("parses session metadata and the last token_count event", () => {
  const content = [
    JSON.stringify({
      timestamp: "2026-06-11T13:28:31.505Z",
      type: "session_meta",
      payload: {
        id: "session-1",
        parent_thread_id: "thread-1",
        cwd: "C:\\Users\\user\\git\\token-monitor",
        originator: "Codex Desktop",
        cli_version: "0.138.0-alpha.7",
        model_provider: "openai",
      },
    }),
    "{not json",
    JSON.stringify({
      timestamp: "2026-06-11T13:29:25.208Z",
      type: "event_msg",
      payload: {
        type: "token_count",
        info: {
          total_token_usage: {
            input_tokens: 100,
            cached_input_tokens: 20,
            output_tokens: 30,
            reasoning_output_tokens: 4,
            total_tokens: 130,
          },
          last_token_usage: {
            input_tokens: 10,
            cached_input_tokens: 2,
            output_tokens: 3,
            reasoning_output_tokens: 1,
            total_tokens: 13,
          },
          model_context_window: 258400,
        },
        rate_limits: {
          limit_id: "codex",
          primary: {
            used_percent: 56,
            window_minutes: 300,
            resets_at: 1781202531,
          },
          secondary: {
            used_percent: 100,
            window_minutes: 10080,
            resets_at: 1781789331,
          },
          plan_type: "plus",
          rate_limit_reached_type: null,
        },
      },
    }),
  ].join("\n");

  const result = parseCodexLogContent(content, "session.jsonl");

  assert.equal(result.filePath, "session.jsonl");
  assert.equal(result.parsedLineCount, 2);
  assert.equal(result.skippedLineCount, 1);
  assert.deepEqual(result.sessionMeta, {
    id: "session-1",
    parentThreadId: "thread-1",
    cwd: "C:\\Users\\user\\git\\token-monitor",
    originator: "Codex Desktop",
    modelProvider: "openai",
    cliVersion: "0.138.0-alpha.7",
  });
  assert.equal(result.lastTokenCount?.totalTokenUsage.totalTokens, 130);
  assert.equal(result.lastTokenCount?.lastTokenUsage.totalTokens, 13);
  assert.equal(result.tokenCounts.length, 1);
  assert.equal(result.currentTurnTokenCounts.length, 1);
  assert.equal(result.lastTokenCount?.rateLimits?.primary?.usedPercent, 56);
  assert.equal(result.lastTokenCount?.rateLimits?.secondary?.usedPercent, 100);
  assert.equal(result.lastTokenCount?.planType, "plus");
  assert.equal(result.lastTokenCount?.modelContextWindow, 258400);
});

test("aggregates token usage across parsed sessions", () => {
  const scan = buildScanResult({
    rootPath: "C:\\Users\\user\\.codex",
    scope: "month",
    period: "2026-06",
    sessions: [
      {
        filePath: "first.jsonl",
        parsedLineCount: 2,
        skippedLineCount: 0,
        tokenCounts: [],
        currentTurnTokenCounts: [],
        lastTokenCount: {
          totalTokenUsage: {
            inputTokens: 100,
            cachedInputTokens: 40,
            outputTokens: 20,
            reasoningOutputTokens: 5,
            totalTokens: 120,
          },
          lastTokenUsage: {
            inputTokens: 10,
            cachedInputTokens: 4,
            outputTokens: 2,
            reasoningOutputTokens: 1,
            totalTokens: 12,
          },
        },
      },
      {
        filePath: "second.jsonl",
        parsedLineCount: 2,
        skippedLineCount: 0,
        tokenCounts: [],
        currentTurnTokenCounts: [],
        lastTokenCount: {
          totalTokenUsage: {
            inputTokens: 200,
            cachedInputTokens: 60,
            outputTokens: 30,
            reasoningOutputTokens: 6,
            totalTokens: 230,
          },
          lastTokenUsage: {
            inputTokens: 20,
            cachedInputTokens: 6,
            outputTokens: 3,
            reasoningOutputTokens: 2,
            totalTokens: 23,
          },
        },
      },
    ],
  });

  assert.equal(scan.filesScanned, 2);
  assert.equal(scan.sessionsWithTokenCount, 2);
  assert.deepEqual(scan.totalTokenUsage, {
    inputTokens: 300,
    cachedInputTokens: 100,
    outputTokens: 50,
    reasoningOutputTokens: 11,
    totalTokens: 350,
  });
  assert.deepEqual(scan.lastTokenUsage, {
    inputTokens: 30,
    cachedInputTokens: 10,
    outputTokens: 5,
    reasoningOutputTokens: 3,
    totalTokens: 35,
  });
});

test("tracks token_count events for the current user turn", () => {
  const content = [
    JSON.stringify({
      type: "event_msg",
      payload: {
        type: "user_message",
      },
    }),
    tokenCountLine(100, 10),
    tokenCountLine(180, 20),
    JSON.stringify({
      type: "event_msg",
      payload: {
        type: "user_message",
      },
    }),
    tokenCountLine(260, 30),
    tokenCountLine(350, 40),
  ].join("\n");

  const result = parseCodexLogContent(content, "turns.jsonl");

  assert.equal(result.tokenCounts.length, 4);
  assert.equal(result.currentTurnTokenCounts.length, 2);
  assert.deepEqual(
    result.currentTurnTokenCounts.map((tokenCount) => tokenCount.lastTokenUsage.totalTokens),
    [30, 40],
  );
  assert.equal(result.lastTokenCount?.lastTokenUsage.totalTokens, 40);
});

function tokenCountLine(totalTokens: number, lastTokens: number): string {
  return JSON.stringify({
    type: "event_msg",
    payload: {
      type: "token_count",
      info: {
        total_token_usage: tokenUsage(totalTokens),
        last_token_usage: tokenUsage(lastTokens),
      },
    },
  });
}

function tokenUsage(totalTokens: number): Record<string, number> {
  return {
    input_tokens: totalTokens,
    cached_input_tokens: 0,
    output_tokens: 0,
    reasoning_output_tokens: 0,
    total_tokens: totalTokens,
  };
}
