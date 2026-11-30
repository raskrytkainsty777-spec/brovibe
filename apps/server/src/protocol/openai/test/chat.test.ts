import { expect, test } from "bun:test";

import { readCompletion } from "../chat-output";
import { chatInput } from "../schemas/chat-input";

const counters = { inputTokens: 8000, outputTokens: 2000, totalTokens: 10_000 };
const secret = "private-fixture-key";
const gatewayInput = {
  model: "fixture/chat",
  messages: [{ role: "user", content: "Hello" }],
};

test("only chat capabilities covered by the tariff reach the provider", () => {
  const tools = [
    {
      type: "function",
      function: { name: "lookup", parameters: { type: "object" } },
    },
  ];
  expect(chatInput.safeParse({ ...gatewayInput, tools }).success).toBe(true);
  expect(
    chatInput.safeParse({ ...gatewayInput, tools: [{ type: "web_search" }] })
      .success
  ).toBe(false);
  expect(
    chatInput.safeParse({ ...gatewayInput, service_tier: "priority" }).success
  ).toBe(false);
  expect(
    chatInput.safeParse({ ...gatewayInput, modalities: ["audio"] }).success
  ).toBe(false);
  expect(chatInput.safeParse({ ...gatewayInput, n: 2 }).success).toBe(false);
});

test("OpenCode reasoning variants preserve standard Chat Completions effort", () => {
  const payload = {
    ...gatewayInput,
    max_completion_tokens: 100,
    stream: true,
    stream_options: { include_usage: true },
  };
  expect(
    chatInput.parse({ ...payload, reasoning_effort: "low" })
  ).toMatchObject({
    reasoning_effort: "low",
  });
  expect(
    chatInput.safeParse({ ...payload, reasoning_effort: "invalid" }).success
  ).toBe(false);
});

test("chat response projection removes account metadata and preserves standard tool calls", () => {
  const call = {
    type: "function",
    id: "call_1",
    function: { name: "lookup", arguments: '{"q":"я"}' },
  };
  const result = readCompletion(
    {
      choices: [
        {
          index: 0,
          message: { role: "assistant", balance: "500", tool_calls: [call] },
        },
      ],
      private_key: secret,
      usage: {
        prompt_tokens: 8000,
        completion_tokens: 2000,
        total_tokens: 10_000,
        balance: "500",
      },
    },
    secret,
    false
  );
  expect(result.usage).toEqual(counters);
  expect(JSON.parse(result.body)).toEqual({
    choices: [{ index: 0, message: { role: "assistant", tool_calls: [call] } }],
    usage: {
      prompt_tokens: 8000,
      completion_tokens: 2000,
      total_tokens: 10_000,
    },
  });
  expect(() =>
    readCompletion(
      {
        choices: [
          { index: 0, message: { role: "assistant", content: secret } },
        ],
      },
      secret,
      false
    )
  ).toThrow();
});
