/* oxlint-disable unicorn/no-await-expression-member -- Assertions read a single field from an HTTP result. */
import assert from "node:assert/strict";

import {
  recordProviderCharge,
  verifyProviderCharge,
} from "./acceptance/billing";
import {
  admin,
  chat,
  login,
  observations,
  operation,
  payload,
  stateFile,
} from "./acceptance/client";
import type { VerificationState } from "./acceptance/client";
import { configure } from "./acceptance/configure";
import { verifyLegacyBinding } from "./acceptance/connectors";
import { verifyCustomerAccount } from "./acceptance/customer";
import { verifyCustomerBilling } from "./acceptance/customer-billing";
import { verifyCustomerUsage } from "./acceptance/customer-usage";
import {
  assertAmounts,
  verifyConcurrency,
  verifyErrors,
  verifyStream,
} from "./acceptance/gateway";
import { verifyJournal } from "./acceptance/journal";
import {
  holdUntilRestart,
  verifyExpiredSession,
  verifyLoginRateLimit,
  verifyRegistrationFailure,
  verifyRestart,
} from "./acceptance/recovery";

const run = async () => {
  const { a, action, b, client, item, key, tariff, tariffs } =
    await configure();
  const response = await client.chat.completions
    .create(payload("reported"))
    .withResponse();
  assert.equal(response.data.choices[0]?.message.content, "Привет");
  assert.ok(
    !JSON.stringify(response.data).includes("internal-fixture-balance")
  );
  const id = response.response.headers.get("x-request-id");
  assert.ok(id);
  const reported = await operation(id);
  assertAmounts(reported, "reported");
  assert.equal(reported.markup, "0.000600000000");

  const calculatedId = await verifyStream(client, async () => {
    assert.equal((await action(b, "test")).status, 200);
    assert.equal((await action(b, "activate")).status, 200);
    assert.equal(
      (await admin(tariffs, "POST", { ...tariff, version: 2, markupBps: 4000 }))
        .status,
      201
    );
    assert.deepEqual((await client.models.list()).data, []);
  });
  const calculated = await operation(calculatedId);
  assertAmounts(calculated, "calculated");
  assert.equal(calculated.upstreamCredentialId, a);
  assert.equal(calculated.tariffVersion, 2);
  assert.equal((await chat(key, "excluded")).status, 404);
  await action(a, "test");
  assert.equal((await action(a, "activate")).status, 200);
  const next = await chat(key, "calculated");
  assert.equal(next.status, 200);
  const nextId = next.headers.get("x-request-id");
  assert.ok(nextId);
  await next.body?.cancel();
  assertAmounts(await operation(nextId), "calculated", "0.003360000000");
  await verifyErrors(key);
  await verifyJournal(key, item.id, calculated);
  const calls = await observations();
  assert.ok(
    calls.every(
      (call) =>
        /^\/(?:sandbox|secondary)\/v1\//u.test(call.path) &&
        !call.path.includes("/v1/v1") &&
        call.cookie === null &&
        call.extraKey === null
    )
  );
  assert.ok(
    calls.some(
      (call) =>
        call.path === "/secondary/v1/models" &&
        call.authorization === "Bearer fixture-key-b"
    )
  );
  assert.equal(calls.filter((call) => call.scenario === "pause").length, 1);
  await verifyConcurrency(key);
  const accounts = await verifyCustomerAccount();
  await verifyCustomerUsage(accounts);
  await verifyCustomerBilling(accounts);
  assert.equal((await admin("/session", "DELETE")).status, 204);
  assert.equal((await admin("/requests")).status, 401);
  const sessionCookie = await login();
  assert.equal((await admin("/session")).status, 200);
  await Bun.write(
    stateFile,
    JSON.stringify({
      clientKey: key,
      savedId: id,
      sessionCookie,
    } satisfies VerificationState)
  );
  process.stdout.write(
    "Сквозная проверка JSON, SSE, ключей, тарифов, журнала и сверки пройдена.\n"
  );
};

switch (Bun.argv[2]) {
  case "bind-legacy": {
    await verifyLegacyBinding();
    break;
  }
  case "provider-charge": {
    await recordProviderCharge();
    break;
  }
  case "provider-reconcile": {
    await verifyProviderCharge();
    break;
  }
  case "hold": {
    await holdUntilRestart();
    break;
  }
  case "restart": {
    await verifyRestart(1);
    break;
  }
  case "volume": {
    await verifyRestart(0);
    break;
  }
  case "expired-session": {
    await verifyExpiredSession();
    break;
  }
  case "login-rate-limit": {
    await verifyLoginRateLimit();
    break;
  }
  case "registration-failure": {
    await verifyRegistrationFailure();
    break;
  }
  default: {
    await run();
  }
}
