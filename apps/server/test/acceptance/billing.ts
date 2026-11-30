import assert from "node:assert/strict";

import type { UpstreamKey } from "../../../admin/src/api";
import {
  admin,
  chat,
  json,
  login,
  operation,
  state,
  stateFile,
  until,
} from "./client";
import {
  addConnector,
  addUpstreamKey,
  enableProviderBilling,
  upstreamAction,
} from "./connectors";
import { assertAmounts } from "./gateway";

export const recordProviderCharge = async () => {
  const saved = await state();
  await login();
  const keys = await json<UpstreamKey[]>(await admin("/upstream-keys"));
  const prior = keys.find((candidate) => candidate.state === "active");
  assert.ok(prior);
  const profile = await addConnector(
    "Сверка A6API",
    "sandbox",
    "a6api",
    "manual"
  );
  const key = await addUpstreamKey("Ключ A6API", "fixture-key-a6", profile.id);
  const tested = await upstreamAction(key, "test");
  assert.equal(tested.status, 200);
  const active = await upstreamAction(key, "activate");
  assert.equal(active.status, 200);
  await enableProviderBilling(profile);
  const response = await chat(saved.clientKey, "a6-settled");
  assert.equal(response.status, 200);
  const a6Id = response.headers.get("x-request-id");
  assert.ok(a6Id);
  await response.body?.cancel();
  await Bun.write(stateFile, JSON.stringify({ ...saved, a6Id }));
  // Reconciliation follows the key that made the charge after another key is activated.
  const retested = await upstreamAction(prior.id, "test");
  assert.equal(retested.status, 200);
  const reactivated = await upstreamAction(prior.id, "activate");
  assert.equal(reactivated.status, 200);
};

export const verifyProviderCharge = async () => {
  const { a6Id } = await state();
  assert.ok(a6Id);
  await login();
  const request = await until(
    () => operation(a6Id),
    ({ accountingStatus }) => accountingStatus === "known"
  );
  assertAmounts(request, "reported", "0.003360000000");
  process.stdout.write(
    "Коннектор A6API подтвердил списание по данным поставщика.\n"
  );
};
