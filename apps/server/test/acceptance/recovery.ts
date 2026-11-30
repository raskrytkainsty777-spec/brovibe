/* oxlint-disable unicorn/no-await-expression-member -- Assertions read a single field from an HTTP result. */
import assert from "node:assert/strict";

import {
  admin,
  chat,
  login,
  model,
  observations,
  operation,
  sdk,
  setSession,
  state,
  stateFile,
} from "./client";
import { assertAmounts } from "./gateway";

export const holdUntilRestart = async () => {
  const data = await state();
  const response = await chat(data.clientKey, "crash", true);
  const id = response.headers.get("x-request-id");
  assert.ok(id && response.body);
  const reader = response.body.getReader();
  await reader.read();
  await Bun.write(stateFile, JSON.stringify({ ...data, interruptedId: id }));
  await reader.read().catch(() => false);
};

export const verifyRestart = async (providerCalls: number) => {
  const { clientKey, interruptedId, savedId } = await state();
  assert.ok(interruptedId);
  await login();
  assertAmounts(await operation(savedId), "reported");
  const interrupted = await operation(interruptedId);
  assert.equal(interrupted.upstreamRequestId, "fixture-crash");
  assert.equal(interrupted.deliveryStatus, "interrupted");
  assert.equal(interrupted.accountingStatus, "needs_review");
  assert.equal(interrupted.cost, null);
  assert.deepEqual(
    (await sdk(clientKey).models.list()).data.map((entry) => entry.id),
    [model]
  );
  assert.equal(
    (await observations()).filter((call) => call.scenario === "crash").length,
    providerCalls
  );
  process.stdout.write(
    "Перезапуск сохранил историю и отметил прерванный вызов без повтора.\n"
  );
};

export const verifyExpiredSession = async () => {
  const { sessionCookie } = await state();
  setSession(sessionCookie);
  assert.equal((await admin("/session")).status, 401);
  assert.equal((await admin("/requests")).status, 401);
  process.stdout.write("Истёкшая сессия потеряла доступ к панели.\n");
};

export const verifyRegistrationFailure = async () => {
  const { clientKey } = await state();
  const before = (await observations()).length;
  const response = await chat(clientKey, "database-error");
  assert.equal(response.status, 500);
  assert.equal((await observations()).length, before);
  process.stdout.write(
    "Ошибка записи в PostgreSQL остановила закупочный вызов.\n"
  );
};

export const verifyLoginRateLimit = async () => {
  await login();
  const password = { username: "operator", password: "fixture-wrong-password" };
  // Vary the forwarded header while all requests come from the same socket IP.
  const responses = await Promise.all(
    Array.from({ length: 11 }, (_, index) =>
      admin("/session", "POST", password, {
        "X-Forwarded-For": `198.51.100.${index + 1}`,
      })
    )
  );
  assert.equal(
    responses.filter((response) => response.status === 401).length,
    10
  );
  const blocked = responses.find((response) => response.status === 429);
  assert.ok(blocked);
  assert.match(blocked.headers.get("retry-after") ?? "", /^\d+$/u);
  assert.equal((await admin("/session")).status, 200);
  process.stdout.write(
    "Лимит входа действует по адресу соединения и сохраняет доступ действующей сессии.\n"
  );
};
