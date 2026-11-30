import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";

import { curlCommand } from "@client/features/connect";

const base = "https://gateway.example.test/v1";
// The stand-in records argv locally and never accesses a network endpoint.
const argv = (command: string) => {
  const result = spawnSync(
    "sh",
    ["-c", `curl() { printf '%s\\0' "$@"; }\n${command}`],
    { encoding: "utf-8" }
  );
  expect(result.status).toBe(0);
  return result.stdout.split("\0").slice(0, -1);
};

test("the catalogue command includes the literal bearer header", () => {
  const example = "fixture_'$(printf altered)";
  expect(argv(curlCommand(base, example))).toEqual([
    `${base}/models`,
    "-H",
    `Authorization: Bearer ${example}`,
  ]);
});

test("the chat command preserves the key and model ID as data", () => {
  const example = "fixture_'quoted";
  const model = "vendor/model'$HOME";
  const args = argv(curlCommand(base, example, model));
  expect(args.slice(0, 6)).toEqual([
    `${base}/chat/completions`,
    "-H",
    `Authorization: Bearer ${example}`,
    "-H",
    "Content-Type: application/json",
    "--data",
  ]);
  expect(JSON.parse(args[6])).toEqual({
    model,
    messages: [{ role: "user", content: "Привет!" }],
  });
});
