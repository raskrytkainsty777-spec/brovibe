import assert from "node:assert/strict";

import type { UpstreamKey } from "../../../admin/src/api";
import type { readUsage } from "../../src/customer/usage/query";
import { admin, chat, json, model } from "./client";
import {
  addConnector,
  addUpstreamKey,
  enableProviderBilling,
  upstreamAction,
} from "./connectors";
import type { verifyCustomerAccount } from "./customer";
import { verifyDelayedReceipt } from "./customer-receipt";

type Accounts = Awaited<ReturnType<typeof verifyCustomerAccount>>;
type Usage = Awaited<ReturnType<typeof readUsage>>;

const activate = async (id: string) => {
  const tested = await upstreamAction(id, "test");
  assert.equal(tested.status, 200);
  const active = await upstreamAction(id, "activate");
  assert.equal(active.status, 200);
};

export const verifyCustomerBilling = async ({ bob, bobKey }: Accounts) => {
  const keys = await json<UpstreamKey[]>(await admin("/upstream-keys"));
  const previous = keys.find((key) => key.state === "active");
  assert.ok(previous);
  const connector = await addConnector(
    "Фактический расход",
    "sandbox",
    "a6api",
    "manual"
  );
  const key = await addUpstreamKey(
    "Тест списания",
    "fixture-key-a6",
    connector.id
  );
  await activate(key);
  const catalog = () => bob("/models").then((response) => json(response));
  const payAsUsed = [
    { id: model, name: "Проверочная модель", pricePerMillionTokensUsd: null },
  ];
  const generate = async (scenario: string) => {
    const response = await chat(bobKey.secret, scenario);
    assert.equal(response.status, 200);
    await response.text();
    const id = response.headers.get("x-request-id");
    assert.ok(id);
    return id;
  };
  const price = async (id: string) => {
    const history = await json<{ items: { priceUsd: string | null }[] }>(
      await bob(`/requests?requestId=${id}`)
    );
    assert.equal(history.items.length, 1);
    return history.items[0]?.priceUsd;
  };
  assert.deepEqual(await catalog(), payAsUsed);
  const manual = await generate("customer-manual");
  assert.equal(await price(manual), null);
  const beforeReceipt = await json<Usage>(await bob("/usage"));
  assert.equal(beforeReceipt.spendUsd, "0.003360000000");
  assert.equal(beforeReceipt.unpricedCount, 1);

  await enableProviderBilling(connector);
  assert.deepEqual(await catalog(), payAsUsed);
  const settled = await generate("customer-settled");
  const finalPrice = await price(settled);
  assert.equal(finalPrice, "0.005304600000");
  const usage = await json<Usage>(await bob("/usage"));
  assert.equal(usage.balanceUsd, "-0.008664600000");
  assert.equal(usage.spendUsd, "0.008664600000");
  assert.equal(usage.unpricedCount, 1);
  assert.equal(usage.requestCount, 3);
  await verifyDelayedReceipt(bob, bobKey.secret);
  await activate(previous.id);
};
