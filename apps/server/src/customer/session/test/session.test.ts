import { expect, test } from "bun:test";

import { Hono } from "hono";

import type { CustomerEnv } from "../../env";
import { registerCustomerSession } from "../routes";

test("a closed signup requires no database and throttles attempts", async () => {
  const app = new Hono<CustomerEnv>();
  registerCustomerSession(app, {
    adminOrigin: "http://localhost",
    adminSessionTtlMs: 60_000,
    adminTrustedProxies: [],
    customerInviteCode: undefined,
  });
  const signup = () =>
    app.request("/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "user@example.org",
        password: "valid-password",
        inviteCode: "unused",
      }),
    });
  const responses = await Promise.all(Array.from({ length: 10 }, signup));
  expect(responses.every(({ status }) => status === 403)).toBe(true);
  const response = await signup();
  expect(response.status).toBe(429);
  expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);
});
