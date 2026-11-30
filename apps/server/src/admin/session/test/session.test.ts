import { expect, test } from "bun:test";

import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";

import { connectDatabase } from "../../../db";
import type { AppEnv } from "../../../runtime/bindings";
import { registerSession } from "../routes";

const adminPasswordHash = Bun.password.hashSync("correct-password", {
  algorithm: "bcrypt",
  cost: 4,
});

const loginRequests = (adminTrustedProxies: string[] = []) => {
  const app = new Hono<AppEnv>();
  // Invalid credentials never connect to PostgreSQL.
  const db = connectDatabase("postgresql://127.0.0.1:1/unused");
  registerSession(
    app,
    {
      adminOrigin: "http://localhost",
      adminPasswordHash,
      adminSessionTtlMs: 60_000,
      adminTrustedProxies,
      adminUsername: "operator",
    },
    bodyLimit({ maxSize: 32 * 1024 })
  );

  return async (peer: string, forwardedFor?: string) => {
    const headers = new Headers({ "Content-Type": "application/json" });
    if (forwardedFor) {
      headers.set("X-Forwarded-For", forwardedFor);
    }
    const request = new Request("http://localhost/session", {
      body: JSON.stringify({
        username: "operator",
        password: "wrong-password",
      }),
      headers,
      method: "POST",
    });
    // Bun only knows the socket of the original request, even for chunked bodies.
    return await app.fetch(request, {
      db,
      server: {
        requestIP: (raw: Request) =>
          raw === request
            ? { address: peer, family: "IPv4", port: 1234 }
            : null,
      },
    });
  };
};

test("login limits each direct peer and ignores untrusted forwarding", async () => {
  const attempt = loginRequests();
  const address = "192.0.2.10";
  const withinLimit = await Promise.all(
    Array.from({ length: 10 }, () => attempt(address))
  );
  expect(withinLimit.map(({ status }) => status)).toEqual(
    Array.from({ length: 10 }, () => 401)
  );

  const blocked = await attempt(address, "198.51.100.5");
  expect(blocked.status).toBe(429);
  expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
  expect(await blocked.json()).toMatchObject({
    error: { code: "login_rate_limited" },
  });
  const other = await attempt("192.0.2.11");
  expect(other.status).toBe(401);
});

test("login uses the first client behind trusted proxies and normalizes IPv6", async () => {
  const attempt = loginRequests(["192.0.2.0/24"]);
  const proxy = "192.0.2.10";
  const withinLimit = await Promise.all(
    Array.from({ length: 10 }, () => attempt(proxy, "2001:db8::1, 192.0.2.11"))
  );
  expect(withinLimit.map(({ status }) => status)).toEqual(
    Array.from({ length: 10 }, () => 401)
  );

  const blocked = await attempt(proxy, "2001:0db8:0:0::1, 192.0.2.11");
  expect(blocked.status).toBe(429);
  const other = await attempt(proxy, "2001:db8::2, 192.0.2.11");
  expect(other.status).toBe(401);
});
