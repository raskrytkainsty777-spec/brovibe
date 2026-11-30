/* oxlint-disable unicorn/no-await-expression-member -- Assertions read a single field from an HTTP result. */
import assert from "node:assert/strict";

import type {
  ClientKey,
  Model,
  Tariff,
  UpstreamKey,
} from "../../../admin/src/api";
import {
  admin,
  chat,
  json,
  login,
  model,
  observations,
  origin,
  sdk,
} from "./client";
import {
  addConnector,
  addUpstreamKey,
  upstreamAction as action,
  verifyEmptyConnectors,
} from "./connectors";

export const configure = async () => {
  assert.equal((await fetch(`${origin}/health/ready`)).status, 200);
  const page = await fetch(`${origin}/admin`);
  assert.equal(page.status, 200);
  const source = await page.text();
  const asset = /src="(?<asset>\/admin\/assets\/[^"]+)"/u.exec(source)?.groups
    ?.asset;
  assert.ok(asset);
  assert.equal((await fetch(`${origin}${asset}`)).status, 200);
  const cabinet = await fetch(origin);
  assert.equal(cabinet.url, `${origin}/cabinet/`);
  assert.equal(cabinet.status, 200);
  assert.equal(cabinet.headers.get("x-frame-options"), "DENY");
  const script = /src="(?<asset>\/cabinet\/assets\/[^"]+)"/u.exec(
    await cabinet.text()
  )?.groups?.asset;
  assert.ok(script);
  assert.equal((await fetch(`${origin}${script}`)).status, 200);
  await login();

  assert.equal(
    (
      await admin(
        "/client-keys",
        "POST",
        { ownerLabel: "client", name: "test" },
        { Origin: "https://elsewhere.example" }
      )
    ).status,
    403
  );
  const key = await json<ClientKey & { secret: string }>(
    await admin("/client-keys", "POST", {
      ownerLabel: "alice@example.test",
      name: "contract",
    }),
    201
  );
  assert.ok(key.secret.startsWith("brovibe_"));
  const revoked = await json<ClientKey & { secret: string }>(
    await admin("/client-keys", "POST", {
      ownerLabel: "fixture operator",
      name: "revoked",
    }),
    201
  );
  const listed = await json<ClientKey[]>(await admin("/client-keys"));
  assert.equal(listed.length, 2);
  assert.ok(!JSON.stringify(listed).includes(key.secret));
  assert.equal(
    (
      await fetch(`${origin}/admin/api/client-keys`, {
        headers: { Authorization: `Bearer ${key.secret}` },
      })
    ).status,
    401
  );
  const initialCalls = (await observations()).length;
  assert.equal(
    (
      await fetch(`${origin}/v1/models`, {
        headers: { Authorization: "Bearer invalid" },
      })
    ).status,
    401
  );
  await admin(`/client-keys/${revoked.id}/revoke`, "POST");
  assert.equal(
    (
      await fetch(`${origin}/v1/models`, {
        headers: { Authorization: `Bearer ${revoked.secret}` },
      })
    ).status,
    401
  );
  assert.equal((await chat(key.secret, "inactive")).status, 503);
  assert.equal((await observations()).length, initialCalls);

  await verifyEmptyConnectors();
  const primary = await addConnector("Основная площадка", "sandbox");
  const secondary = await addConnector("Вторая площадка", "secondary");
  const invalid = await addUpstreamKey(
    "недействующий",
    "fixture-invalid",
    primary.id
  );
  const a = await addUpstreamKey("первый", "fixture-key-a", primary.id);
  const b = await addUpstreamKey("второй", "fixture-key-b", secondary.id);
  assert.notEqual(
    (await json<UpstreamKey>(await action(invalid, "test"))).testResult,
    "ok"
  );
  assert.equal((await action(invalid, "activate")).status, 409);
  const tested = await Promise.all([
    action(a, "test").then((response) => json<UpstreamKey>(response)),
    action(b, "test").then((response) => json<UpstreamKey>(response)),
  ]);
  assert.ok(tested.every((item) => item.testResult === "ok"));
  assert.ok(
    (await Promise.all([action(a, "activate"), action(b, "activate")])).every(
      (response) => response.ok
    )
  );
  assert.equal(
    (await json<UpstreamKey[]>(await admin("/upstream-keys"))).filter(
      (item) => item.state === "active"
    ).length,
    1
  );
  await action(a, "test");
  assert.equal((await action(a, "activate")).status, 200);

  const item = await json<Model>(
    await admin("/models", "POST", {
      externalId: model,
      name: "Проверочная модель",
    }),
    201
  );
  const update = () =>
    admin(`/models/${item.id}`, "PUT", {
      name: item.name,
      approved: true,
      enabled: true,
    });
  assert.equal((await update()).status, 409);
  const tariffs = `/models/${item.id}/tariffs`;
  const tariff = {
    rate: "0.06",
    weight: "4",
    markupBps: 2500,
    evidence: "Тестовый тариф",
  };
  assert.equal(
    (await admin(tariffs, "POST", { ...tariff, version: 0, markupBps: -1 }))
      .status,
    400
  );
  const version = await json<Tariff>(
    await admin(tariffs, "POST", { ...tariff, version: 0, markupBps: 0 }),
    201
  );
  assert.equal(version.markupBps, 0);
  await json<Tariff>(
    await admin(tariffs, "POST", { ...tariff, version: 1 }),
    201
  );
  assert.equal((await update()).status, 200);
  assert.equal(
    (await admin(tariffs, "POST", { ...tariff, version: 1 })).status,
    409
  );
  const client = sdk(key.secret);
  const before = (await observations()).length;
  const list = await client.models.list();
  assert.deepEqual(
    list.data.map((row) => row.id),
    [model]
  );
  assert.deepEqual(
    (await observations())
      .slice(before)
      .map((call) => [call.path, call.authorization]),
    [["/sandbox/v1/models", "Bearer fixture-key-a"]]
  );
  return { a, action, b, client, item, key: key.secret, tariff, tariffs };
};
