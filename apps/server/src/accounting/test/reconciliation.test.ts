import { expect, test } from "bun:test";

import { sharedChargeLookup } from "../reconciliation";
import type { BillingConnection } from "../reconciliation";

test("immediate and background receipt reads share in-flight work and the provider retry window", async () => {
  const receipt = Promise.withResolvers<number>();
  let reads = 0;
  const connection = { credential: { id: "first" } } as BillingConnection;
  const other = { credential: { id: "second" } } as BillingConnection;
  const controller = new AbortController();
  const { lookup, drain } = sharedChargeLookup(() => {
    reads += 1;
    return receipt.promise;
  }, controller.signal);
  const first = lookup(connection);
  expect(lookup(connection)).toBe(first);
  expect(reads).toBe(1);
  receipt.resolve(Date.now() + 60_000);
  await first;
  await lookup(connection);
  expect(reads).toBe(1);
  await lookup(other);
  expect(reads).toBe(2);
  controller.abort();
  await drain();
});
