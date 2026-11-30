import { expect, test } from "bun:test";

import { classifyUpstreamError } from "../../../protocol/openai/errors";
import { normalizeUpstreamBaseUrl } from "../base-url";

const secret = "private-fixture-key";

test("provider paths use a single /v1 and forbid other origins/protocols in the prefix", () => {
  expect(normalizeUpstreamBaseUrl("https://provider.example")).toBe(
    "https://provider.example/v1"
  );
  expect(normalizeUpstreamBaseUrl("https://provider.example/sandbox/v1/")).toBe(
    "https://provider.example/sandbox/v1"
  );
  expect(normalizeUpstreamBaseUrl("https://provider.example/sandbox")).toBe(
    "https://provider.example/sandbox/v1"
  );
  expect(() =>
    normalizeUpstreamBaseUrl("https://provider.example/v1/v1")
  ).toThrow();
  expect(() =>
    normalizeUpstreamBaseUrl("https://provider.example/v1?api-key=ignored")
  ).toThrow();
  expect(() =>
    normalizeUpstreamBaseUrl("http://provider.example/v1")
  ).toThrow();
});

test("budget errors and rate limits are isolated using the stable provider code", () => {
  const budget = classifyUpstreamError(
    429,
    { error: { code: "allowance_exhausted", message: secret } },
    "4"
  );
  expect(budget).toMatchObject({
    code: "upstream_budget_exhausted",
    status: 503,
  });
  expect(budget.retryAfter).toBeUndefined();
  expect(budget.message).not.toContain(secret);
  expect(
    classifyUpstreamError(
      429,
      { error: { code: "weekly_cost_limit_reached" } },
      "4"
    ).status
  ).toBe(503);
  expect(
    classifyUpstreamError(429, { error: { code: "rate_limit_exceeded" } }, "4")
  ).toMatchObject({ retryAfter: "4", status: 429 });
  expect(
    classifyUpstreamError(
      429,
      { error: { code: "upstream_rate_limited" } },
      "4, 8"
    ).retryAfter
  ).toBeUndefined();
});
