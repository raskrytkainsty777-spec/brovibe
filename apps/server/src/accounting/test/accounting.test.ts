import { expect, test } from "bun:test";

import {
  calculateAccounting,
  pricePurchase,
  reportedAmounts,
  validateWeightedUnits,
} from "..";

const tariff = { rateUsd: "0.06", weight: "4", markupBps: 2500 };
const counters = { inputTokens: 8000, outputTokens: 2000, totalTokens: 10_000 };
const prices = {
  purchaseUsd: "0.002400000000",
  clientPriceUsd: "0.003000000000",
  markupUsd: "0.000600000000",
};

test("reported units already include the model weight", () => {
  expect(
    calculateAccounting(tariff, { ...counters, weightedUnits: "40000" })
  ).toMatchObject({
    ...prices,
    accountingStatus: "known",
    source: "reported",
    weightedUnits: "40000.000000000000",
  });
});

test("complete counters give an estimate at the tariff weight", () => {
  expect(calculateAccounting(tariff, counters)).toMatchObject({
    ...prices,
    accountingStatus: "known",
    source: "calculated",
    weightedUnits: "40000.000000000000",
  });
});

test("manual accounting keeps counters and leaves the supplier cost for reconciliation", () => {
  expect(
    calculateAccounting(
      tariff,
      { ...counters, weightedUnits: "40000" },
      "manual"
    )
  ).toMatchObject({
    accountingStatus: "needs_review",
    source: "unknown",
    inputTokens: 8000,
    outputTokens: 2000,
    purchaseUsd: null,
    clientPriceUsd: null,
    markupUsd: null,
  });
});

test("one token preserves fractions of a cent and zero markup is supported", () => {
  expect(
    calculateAccounting(
      { ...tariff, weight: "1" },
      { inputTokens: 1, outputTokens: 0 }
    )
  ).toMatchObject({
    purchaseUsd: "0.000000060000",
    clientPriceUsd: "0.000000075000",
    markupUsd: "0.000000015000",
  });
  expect(pricePurchase("0.0024", 0)).toEqual({
    purchaseUsd: "0.002400000000",
    clientPriceUsd: "0.002400000000",
    markupUsd: "0.000000000000",
  });
});

test("a final zero is known, absent or contradictory evidence is unknown", () => {
  expect(calculateAccounting(tariff, { weightedUnits: "0" })).toMatchObject({
    source: "reported",
    purchaseUsd: "0.000000000000",
  });
  expect(calculateAccounting(tariff, { inputTokens: 8000 })).toMatchObject({
    accountingStatus: "needs_review",
    source: "unknown",
    inputTokens: 8000,
    purchaseUsd: null,
  });
  expect(
    calculateAccounting(tariff, { ...counters, totalTokens: 9900 })
  ).toMatchObject({ accountingStatus: "needs_review", purchaseUsd: null });
  expect(
    calculateAccounting(tariff, {
      inputTokens: Number.MAX_SAFE_INTEGER + 1,
      outputTokens: 0,
    })
  ).toMatchObject({
    accountingStatus: "needs_review",
    inputTokens: null,
    purchaseUsd: null,
  });
  expect(validateWeightedUnits("9999999999999999999")).toBeUndefined();
});

test("unrepresentable provider charges stay available for review", () => {
  expect(
    reportedAmounts(String(Number.MAX_SAFE_INTEGER), 2_147_483_647)
  ).toBeUndefined();
  expect(reportedAmounts("2.5", 1000)).toEqual({
    purchaseUsd: "2.500000000000",
    clientPriceUsd: "2.750000000000",
    markupUsd: "0.250000000000",
  });
});
