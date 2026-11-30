import { expect, test } from "bun:test";

import { a6RetryAt, readA6Charges } from "../receipts";

const settled = JSON.stringify({
  billing_source: "wallet",
  settle_phase: "request_settled",
});
const row = {
  request_id: "supplier-id",
  model_name: "model",
  quota: 5,
  type: 2,
  other: settled,
};
const response = (data: unknown[]) => ({ success: true, data });

test("A6API supplies an exact charge including a confirmed zero", () => {
  const receipts = readA6Charges(
    response([row, { ...row, request_id: "zero", quota: 0 }])
  );
  expect(receipts.get("supplier-id")?.quota).toBe(5);
  expect(receipts.get("zero")?.quota).toBe(0);
});

test("unsettled and malformed A6API receipts stay available for a later retry", () => {
  const receipts = readA6Charges(
    response([
      {
        ...row,
        request_id: "precharge",
        other: JSON.stringify({
          billing_source: "wallet",
          settle_phase: "precharge",
        }),
      },
      { ...row, request_id: "negative", quota: -1 },
      { ...row, request_id: "malformed", other: "null{" },
      { ...row, request_id: "refund", type: 6 },
    ])
  );
  expect(receipts.size).toBe(0);
});

test("duplicate supplier IDs cannot confirm an ambiguous charge", () => {
  const receipts = readA6Charges(response([row, { ...row, quota: 10 }]));
  expect(receipts.get("supplier-id")).toBeNull();
});

test("A6API billing waits for Retry-After seconds or a future HTTP date", () => {
  const now = Date.UTC(2026, 10, 29, 6, 39, 0);
  const inTwoMinutes = now + 120_000;
  expect(a6RetryAt("144", now)).toBe(now + 144_000);
  expect(a6RetryAt(new Date(inTwoMinutes).toUTCString(), now)).toBe(
    inTwoMinutes
  );
  expect(a6RetryAt(null, now)).toBe(now + 60_000);
  expect(a6RetryAt("bad value", now)).toBe(now + 60_000);
  expect(a6RetryAt(new Date(now - 1000).toUTCString(), now)).toBe(now + 60_000);
});
