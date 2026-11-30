import { expect, test } from "bun:test";

import { readCompletionEvent, sseEvents } from "../sse";

const secret = "private-fixture-key";
const counters = { inputTokens: 8000, outputTokens: 2000, totalTokens: 10_000 };

test("accounting accepts usage attached to an SSE finish event", () => {
  const usage = { prompt_tokens: 31, completion_tokens: 5, total_tokens: 36 };
  const delta = { content: "OK" };
  const frame = {
    choices: [{ index: 0, delta, finish_reason: "stop" }],
    usage,
  };
  const event = readCompletionEvent(`data: ${JSON.stringify(frame)}`, secret);
  expect(event).toMatchObject({
    kind: "data",
    usage: { inputTokens: 31, outputTokens: 5, totalTokens: 36 },
  });
});

test("SSE preserves split UTF-8 and tool calls, with accounting only from final usage", async () => {
  const encoded = new TextEncoder().encode(
    `: internal metadata\r\n\r\n` +
      `data: {"choices":[{"index":0,"delta":{"content":"я","tool_calls":[{"index":0,"function":{"arguments":"{"}}]}}],"usage":{"prompt_tokens":1,"completion_tokens":1}}\r\n\r\n` +
      `data: {"choices":[],\ndata: "usage":{"prompt_tokens":8000,"completion_tokens":2000,"total_tokens":10000}}\n\n` +
      `data: [DONE]\r\rdata: incomplete`
  );
  const split = encoded.indexOf(0xd1) + 1;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoded.slice(0, split));
      controller.enqueue(encoded.slice(split));
      controller.close();
    },
  });
  const frames = await Array.fromAsync(sseEvents(body));
  const events = frames.map((frame) => readCompletionEvent(frame, secret));
  expect(events.map(({ kind }) => kind)).toEqual([
    "heartbeat",
    "data",
    "data",
    "done",
  ]);
  expect(events[1]).toMatchObject({ kind: "data", usage: undefined });
  expect(new TextDecoder().decode(events[1]?.bytes)).toContain('"content":"я"');
  expect(new TextDecoder().decode(events[1]?.bytes)).toContain('"tool_calls"');
  expect(events[2]).toMatchObject({ kind: "data", usage: counters });
});

test("an oversized SSE event fails before any partial frame is delivered", async () => {
  const oversized = new TextEncoder().encode(
    `data: ${"x".repeat(256 * 1024)}\n\n`
  );
  const events = sseEvents(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(oversized);
        controller.close();
      },
    })
  );
  await expect(events.next()).rejects.toThrow("invalid response");
});

test("internal stream usage is metered without adding a client-visible frame", () => {
  const usage = { prompt_tokens: 8, completion_tokens: 2, total_tokens: 10 };
  const hidden = readCompletionEvent(
    `data: ${JSON.stringify({ choices: [], usage })}`,
    secret,
    true
  );
  expect(hidden).toMatchObject({
    kind: "data",
    bytes: undefined,
    usage: { inputTokens: 8, outputTokens: 2, totalTokens: 10 },
  });
  const finish = readCompletionEvent(
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "OK" }, finish_reason: "stop" }], usage })}`,
    secret,
    true
  );
  const body = new TextDecoder().decode(finish.bytes);
  expect(body).toContain('"content":"OK"');
  expect(body).not.toContain("usage");
  expect(finish).toMatchObject({ usage: { totalTokens: 10 } });
});
