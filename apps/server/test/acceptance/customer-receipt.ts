import assert from "node:assert/strict";

import { fixture, json, origin, payload, until } from "./client";
import type { verifyCustomerAccount } from "./customer";

export const verifyDelayedReceipt = async (
  cabinet: Awaited<ReturnType<typeof verifyCustomerAccount>>["bob"],
  key: string
) => {
  const response = await fetch(`${origin}/v1/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ...payload("customer-late"), stream: true }),
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 200);
  const stream = await response.text();
  assert.ok(stream.includes("data: [DONE]") && !stream.includes('"usage"'));
  const id = response.headers.get("x-request-id");
  assert.ok(id);
  const receipt = async () => {
    const page = await json<{ items: { priceUsd: string | null }[] }>(
      await cabinet(`/requests?requestId=${id}`)
    );
    assert.equal(page.items.length, 1);
    return page.items[0]?.priceUsd;
  };
  assert.equal(await receipt(), null);
  const released = await fetch(`${fixture}/release-customer-receipt`, {
    method: "POST",
  });
  assert.equal(released.status, 204);
  const charged = await until(receipt, (value) => value !== null);
  assert.equal(charged, "0.001400000000");
};
