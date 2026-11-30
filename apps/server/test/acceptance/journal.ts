/* oxlint-disable unicorn/no-await-expression-member -- Assertions read a single field from an HTTP result. */
import assert from "node:assert/strict";

import type { Operation, Summary } from "../../../admin/src/api";
import { admin, chat, json, operation } from "./client";

const resolve = (requestId: string, cost: string, version: number) =>
  admin(`/requests/${requestId}/resolve`, "POST", {
    cost,
    version,
    evidence: "Тестовая запись о закупке",
    reference: `fixture-${requestId}`,
  });

export const verifyJournal = async (
  key: string,
  modelId: string,
  calculated: Operation
) => {
  const calculatedId = calculated.id;
  const unknown = await chat(key, "unknown");
  const unknownId = unknown.headers.get("x-request-id");
  assert.ok(unknownId);
  await unknown.body?.cancel();
  const unresolved = await operation(unknownId);
  assert.equal(unresolved.cost, null);
  assert.equal(unresolved.accountingStatus, "needs_review");
  assert.equal(
    (
      await admin(`/requests/${unknownId}/resolve`, "POST", {
        version: unresolved.version,
        cost: "0.004",
        evidence: "",
        reference: "fixture",
      })
    ).status,
    400
  );

  const pair = await Promise.all([
    resolve(unknownId, "0.004", unresolved.version),
    resolve(unknownId, "0.004", unresolved.version),
  ]);
  assert.deepEqual(pair.map((reply) => reply.status).toSorted(), [200, 409]);
  const resolved = await operation(unknownId);
  assert.equal(resolved.price, "0.005600000000");
  assert.equal(resolved.markup, "0.001600000000");
  assert.equal(resolved.deliveryStatus, "completed");
  assert.equal(resolved.source, "manual");
  assert.equal(
    (await resolve(calculatedId, "0", calculated.version)).status,
    200
  );
  assert.equal((await operation(calculatedId)).previousCost, "0.002400000000");

  const summary = await json<Summary>(
    await admin(`/summary?modelId=${modelId}`)
  );
  assert.equal(summary.sources.manual, 2);
  assert.equal(summary.calculated.cost, "0.002400000000");
  assert.equal(summary.needsReview, 6);
  assert.equal(summary.known.cost, "0.008800000000");
  const first = await json<{ items: Operation[]; nextCursor: string }>(
    await admin(`/requests?modelId=${modelId}&limit=2`)
  );
  const second = await json<{ items: Operation[] }>(
    await admin(
      `/requests?modelId=${modelId}&limit=2&cursor=${encodeURIComponent(first.nextCursor)}`
    )
  );
  assert.equal(
    new Set([...first.items, ...second.items].map((row) => row.id)).size,
    4
  );
};
