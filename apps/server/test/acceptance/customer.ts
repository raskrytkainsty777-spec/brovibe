/* oxlint-disable unicorn/no-await-expression-member -- Assertions read status or a single field of an HTTP result. */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

import { admin, json, origin } from "./client";

interface CustomerKey {
  createdAt: string;
  id: string;
  name: string;
  prefix: string;
  revokedAt: string | null;
}

const cabinet =
  (cookie = "") =>
  (path: string, method = "GET", data?: object, requestOrigin = origin) =>
    fetch(`${origin}/cabinet/api${path}`, {
      body: data && JSON.stringify(data),
      headers: {
        Cookie: cookie,
        Origin: requestOrigin,
        "Content-Type": "application/json",
      },
      method,
    });

const readCookie = (response: Response) => {
  const value = response.headers.get("set-cookie");
  assert.ok(
    value &&
      value.includes("HttpOnly") &&
      value.includes("SameSite=Strict") &&
      value.includes("Path=/cabinet/api")
  );
  const [cookie] = value.split(";");
  assert.ok(cookie);
  return cookie;
};

export const verifyCustomerAccount = async () => {
  const inviteCode = Bun.env.TEST_CUSTOMER_INVITE_CODE;
  assert.ok(inviteCode, "Задайте TEST_CUSTOMER_INVITE_CODE");
  const anonymous = cabinet();
  const password = randomBytes(16).toString("hex");
  const email = "alice@example.test";
  const credentials = { email, password };
  const signup = { ...credentials, email: email.toUpperCase(), inviteCode };
  assert.equal((await anonymous("/keys")).status, 401);
  assert.equal(
    (await anonymous("/signup", "POST", signup, "https://elsewhere.example"))
      .status,
    403
  );
  assert.equal(
    (await anonymous("/signup", "POST", { ...signup, inviteCode: "wrong" }))
      .status,
    403
  );

  const registered = await anonymous("/signup", "POST", signup);
  const oldCookie = readCookie(registered);
  const account = await json<{ id: string; email: string }>(registered, 201);
  assert.deepEqual(Object.keys(account).toSorted(), ["email", "id"]);
  assert.equal(account.email, email);
  assert.equal(
    (await anonymous("/signup", "POST", { ...signup, email })).status,
    409
  );
  assert.equal((await cabinet(oldCookie)("/session", "DELETE")).status, 204);
  assert.equal((await cabinet(oldCookie)("/session")).status, 401);
  assert.equal(
    (
      await anonymous("/session", "POST", {
        ...credentials,
        password: "incorrect",
      })
    ).status,
    401
  );
  const signedIn = await anonymous("/session", "POST", credentials);
  const aliceCookie = readCookie(signedIn);
  assert.notEqual(aliceCookie, oldCookie);
  assert.deepEqual(await json(signedIn), account);
  const alice = cabinet(aliceCookie);
  assert.deepEqual(await json(await alice("/session")), account);
  assert.equal(
    (
      await fetch(`${origin}/admin/api/client-keys`, {
        headers: { Cookie: aliceCookie },
      })
    ).status,
    401
  );

  const second = await anonymous("/signup", "POST", {
    ...signup,
    email: "bob@example.test",
  });
  assert.equal(second.status, 201);
  const bob = cabinet(readCookie(second));

  const [legacy] = await json<{ id: string }[]>(await admin("/client-keys"));
  assert.ok(legacy);
  assert.deepEqual(await json(await alice("/keys")), []);
  assert.equal((await alice(`/keys/${legacy.id}/revoke`, "POST")).status, 404);
  const aliceKey = await json<CustomerKey & { secret: string }>(
    await alice("/keys", "POST", { name: "First" }),
    201
  );
  assert.equal((await bob(`/keys/${aliceKey.id}/revoke`, "POST")).status, 404);
  assert.deepEqual(await json(await bob("/keys")), []);
  const bobKey = await json<CustomerKey & { secret: string }>(
    await bob("/keys", "POST", { name: "Second" }),
    201
  );
  const listed = await json<CustomerKey[]>(await alice("/keys"));
  assert.deepEqual(
    listed.map(({ id }) => id),
    [aliceKey.id]
  );
  assert.deepEqual(Object.keys(listed[0] ?? {}).toSorted(), [
    "createdAt",
    "id",
    "name",
    "prefix",
    "revokedAt",
  ]);
  assert.ok(aliceKey.secret.startsWith(aliceKey.prefix));
  assert.equal(
    (await alice("/keys", "POST", { name: "invalid", customerId: account.id }))
      .status,
    400
  );
  const temporary = await json<CustomerKey & { secret: string }>(
    await alice("/keys", "POST", { name: "temporary" }),
    201
  );
  const revoke = () => alice(`/keys/${temporary.id}/revoke`, "POST");
  const revoked = await json<CustomerKey>(await revoke());
  assert.ok(revoked.revokedAt);
  assert.deepEqual(await json(await revoke()), revoked);
  assert.equal(
    (
      await fetch(`${origin}/v1/models`, {
        headers: { Authorization: `Bearer ${temporary.secret}` },
      })
    ).status,
    401
  );
  return { alice, bob, aliceKey, bobKey };
};
