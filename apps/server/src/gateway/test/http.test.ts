import { expect, mock, onTestFinished, setSystemTime, test } from "bun:test";

import { createGateway } from "..";
import type { Database } from "../../db";

const fixtureGateway = (...clients: { id: string }[]) => {
  const select = mock(() => ({
    from: () => ({
      where: () => ({ limit: () => clients }),
    }),
  }));
  const gateway = createGateway({
    connect: () => ({
      listModels: () => {
        throw new Error("No upstream access expected");
      },
      openChat: () => {
        throw new Error("No upstream access expected");
      },
    }),
    decryptCredential: () => "",
  });
  const db = { select } as unknown as Database;
  return {
    request: (path: string, init: RequestInit) =>
      gateway.request(path, init, { db }),
    select,
  };
};

test("the two API routes share a per-key limit before authentication queries", async () => {
  const now = Date.now();
  onTestFinished(() => setSystemTime());
  setSystemTime(now);
  const { request, select } = fixtureGateway();
  const headers = { Authorization: "Bearer brovibe_first_key" };
  const attempts = Array.from({ length: 100 }, (_, index) =>
    index % 2 === 0
      ? request("/models", { headers })
      : request("/chat/completions", { headers, method: "POST" })
  );
  const responses = await Promise.all(attempts);
  expect(responses.every(({ status }) => status === 401)).toBe(true);
  expect(select).toHaveBeenCalledTimes(100);

  for (const rejected of await Promise.all([
    request("/models", { headers }),
    request("/chat/completions", { headers, method: "POST" }),
  ])) {
    expect(rejected.status).toBe(429);
    expect(rejected.headers.get("Retry-After")).toBe("1");
    // oxlint-disable-next-line no-await-in-loop -- Each rejected response has its own body.
    expect(await rejected.json()).toMatchObject({
      error: { code: "rate_limit_exceeded", type: "rate_limit_error" },
    });
  }
  expect(select).toHaveBeenCalledTimes(100);

  const other = await request("/models", {
    headers: { Authorization: "Bearer brovibe_other_key" },
  });
  expect(other.status).toBe(401);
  expect(select).toHaveBeenCalledTimes(101);

  setSystemTime(now + 1000);
  const nextWindow = await request("/models", { headers });
  expect(nextWindow.status).toBe(401);
  expect(select).toHaveBeenCalledTimes(102);
});

test("chat rejects oversized and malformed bodies before reserving a request", async () => {
  const { request } = fixtureGateway({ id: "client-id" });
  const headers = { Authorization: "Bearer brovibe_fixture_key" };
  const requests = [
    new Uint8Array(1024 * 1024 + 1),
    new Uint8Array([0xc3, 0x28]),
  ].map((body) =>
    request("/chat/completions", { headers, method: "POST", body })
  );
  const [oversized, malformed] = await Promise.all(requests);
  expect(oversized?.status).toBe(413);
  expect(malformed?.status).toBe(400);
});

test("Hono validation distinguishes invalid JSON, UTF-8 and unsupported fields", async () => {
  const { request } = fixtureGateway({ id: "client-id" });
  const headers = {
    Authorization: "Bearer brovibe_fixture_key",
    "Content-Type": "application/json",
  };
  const badUtf8 = new Uint8Array([
    ...new TextEncoder().encode(
      '{"model":"fixture","messages":[{"role":"user","content":"'
    ),
    0xc3,
    0x28,
    ...new TextEncoder().encode('"}]}'),
  ]);
  const responses = await Promise.all(
    ["{", badUtf8, JSON.stringify({ model: "fixture" })].map((body) =>
      request("/chat/completions", { headers, method: "POST", body })
    )
  );
  expect(responses.map(({ status }) => status)).toEqual([400, 400, 400]);
  const payloads = await Promise.all(
    responses.map((response) => response.json())
  );
  expect(payloads).toMatchObject([
    {
      error: {
        code: "invalid_request_error",
        message: "The chat request must contain valid JSON.",
      },
    },
    {
      error: {
        code: "invalid_request_error",
        message: "The chat request must contain valid JSON.",
      },
    },
    {
      error: {
        code: "invalid_request_error",
        message: "The chat request contains invalid or unsupported parameters.",
      },
    },
  ]);
});
