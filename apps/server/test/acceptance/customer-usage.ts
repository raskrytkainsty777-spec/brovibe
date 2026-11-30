import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import type { readUsage } from "../../src/customer/usage/query";
import { admin, chat, json, model, operation } from "./client";
import type { verifyCustomerAccount } from "./customer";

type Usage = Awaited<ReturnType<typeof readUsage>>;

type Accounts = Awaited<ReturnType<typeof verifyCustomerAccount>>;

interface Page {
  items: {
    id: string;
    priceUsd: string | null;
    keyName: string;
    startedAt: string;
  }[];
  nextCursor: string | null;
}

const send = async (secret: string, scenario: string) => {
  const response = await chat(secret, scenario);
  assert.equal(response.status, 200);
  await response.text();
  const id = response.headers.get("x-request-id");
  assert.ok(id);
  return id;
};

export const verifyCustomerUsage = async ({
  alice,
  aliceKey,
  bob,
  bobKey,
}: Accounts) => {
  assert.deepEqual(await json(await alice("/models")), [
    {
      id: model,
      name: "Проверочная модель",
      pricePerMillionTokensUsd: "0.336000000000",
    },
  ]);
  const { daily: emptyDays, ...emptySummary } = await json<Usage>(
    await alice("/usage")
  );
  assert.equal(emptyDays.length, 30);
  const dayMs = 86_400_000;
  const [firstDay] = emptyDays;
  assert.ok(firstDay);
  for (const [index, day] of emptyDays.entries()) {
    assert.deepEqual(day, {
      date: new Date(Date.parse(firstDay.date) + index * dayMs)
        .toISOString()
        .slice(0, 10),
      requestCount: 0,
      unpricedCount: 0,
      inputTokens: "0",
      outputTokens: "0",
      spendUsd: "0",
    });
  }
  assert.deepEqual(emptySummary, {
    requestCount: 0,
    unpricedCount: 0,
    inputTokens: "0",
    outputTokens: "0",
    spendUsd: "0",
    balanceUsd: "0.000000000000",
  });
  const priced = await send(aliceKey.secret, "Привет!");
  const noUsage = await send(aliceKey.secret, "unknown");
  const other = await send(bobKey.secret, "calculated");
  const revoke = await alice(`/keys/${aliceKey.id}/revoke`, "POST");
  assert.equal(revoke.status, 200);
  const { daily, ...summary } = await json<Usage>(await alice("/usage"));
  assert.equal(
    daily.reduce((total, day) => total + day.requestCount, 0),
    2
  );
  assert.deepEqual(summary, {
    requestCount: 2,
    unpricedCount: 1,
    inputTokens: "8000",
    outputTokens: "2000",
    spendUsd: "0.003360000000",
    balanceUsd: "-0.003360000000",
  });
  const first = await json<Page>(await alice("/requests?limit=1"));
  assert.ok(first.nextCursor);
  const [noUsageRow] = first.items;
  assert.ok(noUsageRow);
  assert.equal(first.items.length, 1);
  assert.deepEqual(noUsageRow, {
    id: noUsage,
    model,
    keyName: aliceKey.name,
    startedAt: noUsageRow.startedAt,
    deliveryStatus: "completed",
    inputTokens: null,
    outputTokens: null,
    priceUsd: null,
  });
  const second = await json<Page>(
    await alice(`/requests?limit=1&cursor=${first.nextCursor}`)
  );
  assert.equal(second.nextCursor, null);
  assert.deepEqual(
    second.items.map(({ id, priceUsd }) => [id, priceUsd]),
    [[priced, "0.003360000000"]]
  );
  const debits = () =>
    alice("/requests?chargesOnly=true&limit=1").then(json<Page>);
  assert.deepEqual(await debits(), second);
  const [pricedRow] = second.items;
  assert.ok(pricedRow);
  const dayOfCharge = daily.find(
    ({ date }) => date === pricedRow.startedAt.slice(0, 10)
  );
  assert.ok(dayOfCharge);
  assert.equal(dayOfCharge.inputTokens, "8000");
  assert.equal(dayOfCharge.outputTokens, "2000");
  assert.equal(dayOfCharge.spendUsd, summary.spendUsd);

  const audit = await operation(noUsage);
  const resolved = await admin(`/requests/${noUsage}/resolve`, "POST", {
    version: audit.version,
    cost: "0.05",
    evidence: "Операторская сверка",
    reference: "fixture",
  });
  assert.equal(resolved.status, 200);
  const afterReview = await json<Usage>(await alice("/usage"));
  assert.equal(afterReview.balanceUsd, "-0.073360000000");
  assert.equal(afterReview.spendUsd, "0.073360000000");
  assert.equal(afterReview.unpricedCount, 0);
  assert.equal(afterReview.requestCount, 2);
  assert.deepEqual(await json(await alice(`/requests?requestId=${noUsage}`)), {
    items: [{ ...noUsageRow, priceUsd: "0.070000000000" }],
    nextCursor: null,
  });
  const chargedAfterReview = await debits();
  assert.equal(chargedAfterReview.items[0]?.id, noUsage);
  assert.ok(chargedAfterReview.nextCursor);
  assert.deepEqual(
    await json(
      await alice(
        `/requests?chargesOnly=true&limit=1&cursor=${chargedAfterReview.nextCursor}`
      )
    ),
    second
  );
  const otherPage = await json<Page>(await bob("/requests"));
  assert.deepEqual(
    otherPage.items.map(({ id }) => id),
    [other]
  );
  assert.deepEqual(
    await json(await bob(`/requests?cursor=${first.nextCursor}`)),
    { items: [], nextCursor: null }
  );
  assert.deepEqual(
    await json(await alice(`/requests?requestId=${priced}`)),
    second
  );
  const empty = { items: [], nextCursor: null };
  assert.deepEqual(
    await json(await alice(`/requests?requestId=${other}`)),
    empty
  );
  assert.deepEqual(
    await json(await alice(`/requests?requestId=${randomUUID()}`)),
    empty
  );
  const invalid = await Promise.all([
    alice("/requests?requestId=invalid"),
    alice("/requests?cursor=not_a_cursor"),
    alice("/requests?limit=101"),
    alice(`/requests?clientKeyId=${bobKey.id}`),
  ]);
  assert.deepEqual(
    invalid.map(({ status }) => status),
    [400, 400, 400, 400]
  );
};
