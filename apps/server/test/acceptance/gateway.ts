/* oxlint-disable unicorn/no-await-expression-member -- Assertions read a single field from an HTTP result. */
/* oxlint-disable eslint/no-await-in-loop -- The scenarios share server state and polling waits between attempts. */
import assert from "node:assert/strict";

import type OpenAI from "openai";

import type { Operation } from "../../../admin/src/api";
import { chat, fixture, operation, payload, until } from "./client";

export const assertAmounts = (
  row: Operation,
  source: Operation["source"],
  price = "0.003000000000"
) => {
  assert.equal(row.source, source);
  assert.equal(row.cost, "0.002400000000");
  assert.equal(row.price, price);
};

const release = async () => {
  assert.equal(
    (await fetch(`${fixture}/release`, { method: "POST" })).status,
    204
  );
};

export const verifyStream = async (
  client: OpenAI,
  switchConfiguration: () => Promise<void>
) => {
  const completion = await client.chat.completions
    .create({
      ...payload("pause"),
      stream: true,
      stream_options: { include_usage: true },
    })
    .withResponse();
  const iterator = completion.data[Symbol.asyncIterator]();
  const id = completion.response.headers.get("x-request-id");
  assert.ok(id);
  const first = await iterator.next();
  assert.equal(first.value?.choices[0]?.delta.content, "я");
  assert.equal(
    first.value?.choices[0]?.delta.tool_calls?.[0]?.function?.arguments,
    "{"
  );
  await switchConfiguration();
  await release();
  const tail = await iterator.next();
  assert.equal(
    tail.value?.choices[0]?.delta.tool_calls?.[0]?.function?.arguments,
    "}"
  );
  const final = await iterator.next();
  assert.equal(final.value?.usage?.total_tokens, 10_000);
  assert.equal((await iterator.next()).done, true);
  return id;
};

export const verifyErrors = async (key: string) => {
  for (const [scenario, status, retry] of [
    ["budget", 503, null],
    ["rate", 429, "4"],
    ["redirect", 502, null],
    ["zero", 400, null],
    ["before", 502, null],
  ] as const) {
    const response = await chat(key, scenario, scenario === "before");
    assert.equal(response.status, status, scenario);
    assert.equal(response.headers.get("retry-after"), retry);
    const id = response.headers.get("x-request-id");
    assert.ok(id);
    const error = await response.text();
    assert.doesNotMatch(error, /fixture-key-a|Скрытый баланс/u);
    if (scenario === "zero") {
      const row = await operation(id);
      assert.equal(row.cost, "0.000000000000");
      assert.equal(row.deliveryStatus, "failed");
    }
  }
  const cancelled = new AbortController();
  const response = await chat(key, "cancel", true, cancelled.signal);
  const id = response.headers.get("x-request-id");
  assert.ok(id && response.body);
  const reader = response.body.getReader();
  await reader.read();
  cancelled.abort();
  await reader.cancel().catch(() => false);
  await until(
    () => operation(id),
    (row) => row.deliveryStatus === "cancelled"
  );
  await release();
  const ended = await chat(key, "break", true);
  const brokenId = ended.headers.get("x-request-id");
  assert.ok(brokenId && ended.body);
  const brokenReader = ended.body.getReader();
  await brokenReader.read();
  await release();
  await brokenReader.read().catch(() => false);
  const row = await until(
    () => operation(brokenId),
    (item) => item.deliveryStatus !== "in_progress"
  );
  assert.equal(row.upstreamRequestId, "fixture-break");
  assert.equal(row.accountingStatus, "needs_review");
  assert.equal(row.cost, null);
};

export const verifyConcurrency = async (key: string) => {
  // Keep more streams open than the former process-wide cap of twenty.
  const streams = await Promise.all(
    Array.from({ length: 24 }, (_, index) =>
      chat(key, `parallel-${index}`, true)
    )
  );
  try {
    assert.ok(streams.every((response) => response.status === 200));
    const response = await chat(key, "parallel-json");
    assert.equal(response.status, 200);
    await response.body?.cancel();
  } finally {
    await release();
    const completed = await Promise.all(
      streams.map((response) => response.text())
    );
    assert.ok(completed.every((body) => body.includes("data: [DONE]")));
  }
};
