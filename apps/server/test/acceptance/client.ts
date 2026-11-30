/* oxlint-disable eslint/no-await-in-loop -- Polling waits for one result at a time. */
import assert from "node:assert/strict";

import OpenAI from "openai";

import type { Operation } from "../../../admin/src/api";

export const origin = Bun.env.TEST_ORIGIN ?? "http://127.0.0.1:3000";
export const fixture = Bun.env.TEST_PROVIDER ?? "https://localhost:3443";
export const stateFile = Bun.file(
  Bun.env.TEST_STATE_FILE ?? "/tmp/brovibe-acceptance.json"
);
export const model = "fixture/chat";
let cookie = "";

export const admin = (
  path: string,
  method = "GET",
  data?: object,
  headers?: HeadersInit
) =>
  fetch(`${origin}/admin/api${path}`, {
    method,
    headers: {
      Cookie: cookie,
      Origin: origin,
      "Content-Type": "application/json",
      ...headers,
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });

export const json = async <T>(response: Response, status = 200): Promise<T> => {
  const text = await response.text();
  assert.equal(response.status, status, text);
  return JSON.parse(text) as T;
};

export const login = async () => {
  const password = Bun.env.TEST_ADMIN_PASSWORD;
  assert.ok(password, "Задайте TEST_ADMIN_PASSWORD");
  const response = await admin("/session", "POST", {
    username: "operator",
    password,
  });
  assert.equal(response.status, 200);
  const header = response.headers.get("set-cookie");
  assert.match(header ?? "", /HttpOnly/iu);
  assert.match(header ?? "", /SameSite=Strict/iu);
  assert.match(header ?? "", /Path=\/admin/iu);
  cookie = header?.split(";")[0] ?? "";
  return cookie;
};

export const sdk = (apiKey: string) =>
  new OpenAI({
    apiKey,
    baseURL: `${origin}/v1`,
    maxRetries: 0,
    timeout: 15_000,
  });

export const payload = (scenario: string) => ({
  model,
  messages: [{ role: "user" as const, content: scenario }],
});

export const chat = (
  key: string,
  scenario: string,
  stream = false,
  signal?: AbortSignal
) =>
  fetch(`${origin}/v1/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Cookie: "client-cookie",
      "X-Api-Key": "client-extra-secret",
    },
    body: JSON.stringify({
      ...payload(scenario),
      stream,
      ...(stream && { stream_options: { include_usage: true } }),
    }),
    signal,
  });

interface Observation {
  authorization: string | null;
  cookie: string | null;
  extraKey: string | null;
  path: string;
  scenario: string;
}

export const observations = () =>
  fetch(`${fixture}/observations`).then((response) =>
    json<Observation[]>(response)
  );

export const setSession = (value: string) => {
  cookie = value;
};

export const operation = (id: string) =>
  admin(`/requests/${id}`).then((response) => json<Operation>(response));

export const until = async <T>(
  get: () => Promise<T>,
  predicate: (value: T) => boolean
) => {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const value = await get();
    if (predicate(value)) {
      return value;
    }
    await Bun.sleep(60);
  }
  throw new Error("Истекло ожидание состояния.");
};

export interface VerificationState {
  clientKey: string;
  a6Id?: string;
  interruptedId?: string;
  savedId: string;
  sessionCookie: string;
}

export const state = () => stateFile.json() as Promise<VerificationState>;
