import assert from "node:assert/strict";

import type {
  ConnectorInventory,
  ProviderConnector,
  UpstreamKey,
} from "../../../admin/src/api";
import { admin, json, login } from "./client";

const fixtureSettings = {
  requestIdHeader: "x-fixture-request-id",
  weightedUnitsHeader: "x-fixture-weighted-units",
  weightedUnitsJsonFinal: true,
  weightedUnitsSseFinal: false,
  headersTimeoutMs: 5000,
  idleTimeoutMs: 45_000,
};

export const addConnector = (
  name: string,
  path: "sandbox" | "secondary",
  kind = "openai",
  accountingMode: ProviderConnector["accountingMode"] = "weighted"
) =>
  admin("/connectors", "POST", {
    baseUrl: `https://provider:3443/${path}/v1`,
    kind,
    name,
    accountingMode,
    ...fixtureSettings,
  }).then((response) => json<ProviderConnector>(response, 201));

export const addUpstreamKey = async (
  name: string,
  secret: string,
  connectorId: string
) => {
  const item = await json<UpstreamKey>(
    await admin("/upstream-keys", "POST", { name, secret, connectorId }),
    201
  );
  assert.ok(!JSON.stringify(item).includes(secret));
  assert.equal(item.state, "draft");
  assert.equal(item.connectorId, connectorId);
  return item.id;
};

export const upstreamAction = (id: string, name: string) =>
  admin(`/upstream-keys/${id}/${name}`, "POST");

export const verifyEmptyConnectors = async () => {
  const { items, kinds } = await json<ConnectorInventory>(
    await admin("/connectors")
  );
  assert.deepEqual(items, []);
  assert.ok(
    kinds.some(({ id, supportsBilling }) => id === "a6api" && supportsBilling)
  );
  const invalidAddress = await admin("/connectors", "POST", {
    name: "Invalid",
    kind: "openai",
    baseUrl: "http://provider:3443/v1",
  });
  assert.equal(invalidAddress.status, 400);
  const unsupportedBilling = await admin("/connectors", "POST", {
    name: "Unsupported",
    kind: "openai",
    baseUrl: "https://provider:3443/v1",
    accountingMode: "provider",
  });
  assert.equal(unsupportedBilling.status, 400);
};

export const enableProviderBilling = async (profile: ProviderConnector) => {
  const { id, kind: _kind, baseUrl: _baseUrl, ...settings } = profile;
  const body = {
    ...fixtureSettings,
    version: settings.version,
    name: settings.name,
    accountingMode: "provider",
  };
  const path = `/connectors/${id}`;
  const immutable = await admin(path, "PUT", {
    ...body,
    baseUrl: "https://other.example/v1",
  });
  assert.equal(immutable.status, 400);
  const update = await json<ProviderConnector>(await admin(path, "PUT", body));
  assert.equal(update.version, profile.version + 1);
  const stale = await admin(path, "PUT", body);
  assert.equal(stale.status, 409);
};

export const verifyLegacyBinding = async () => {
  await login();
  const id = "68d356db-ce2c-44cd-b7cb-8a74cabfe8d4";
  const { items } = await json<ConnectorInventory>(await admin("/connectors"));
  const profile = items.find(({ name }) => name === "Основная площадка");
  assert.ok(profile);
  const unbound = await upstreamAction(id, "activate");
  assert.equal(unbound.status, 409);
  const path = `/upstream-keys/${id}/connector`;
  const dto = await json<UpstreamKey>(
    await admin(path, "PATCH", { connectorId: profile.id })
  );
  assert.equal(dto.connectorId, profile.id);
  assert.equal(dto.state, "draft");
  const repeat = await admin(path, "PATCH", { connectorId: profile.id });
  assert.equal(repeat.status, 409);
  const untested = await upstreamAction(id, "activate");
  assert.equal(untested.status, 409);
  process.stdout.write(
    "Миграция сохранила старый ключ, привязка требует повторной проверки.\n"
  );
};
