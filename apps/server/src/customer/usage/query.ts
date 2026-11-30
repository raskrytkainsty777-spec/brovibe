import { and, count, eq, gte, lt, sql, sum } from "drizzle-orm";

import { requireRow } from "../../admin/shared/http";
import type { Database } from "../../db";
import { clientKeys, customers, requests } from "../../schema";

export const ownedKey = (customerId: string) =>
  and(
    eq(requests.clientKeyId, clientKeys.id),
    eq(clientKeys.customerId, customerId)
  );

const spend = sql`coalesce(${sum(requests.clientPriceUsd)}, 0)`;
const totals = {
  requestCount: count(requests.id),
  unpricedCount:
    sql<number>`count(*) filter (where ${requests.deliveryStatus} <> 'in_progress' and ${requests.clientPriceUsd} is null)`.mapWith(
      Number
    ),
  inputTokens: sql<string>`coalesce(${sum(requests.inputTokens)}, 0)::text`,
  outputTokens: sql<string>`coalesce(${sum(requests.outputTokens)}, 0)::text`,
  spendUsd: sql<string>`${spend}::text`,
};
const dayMs = 86_400_000;
const numberOfDays = 30;

export const readUsage = (db: Database, customerId: string) => {
  const today = new Date().setUTCHours(0, 0, 0, 0);
  const start = today - (numberOfDays - 1) * dayMs;
  const date = sql<string>`to_char(${requests.startedAt} at time zone 'UTC', 'YYYY-MM-DD')`;

  // Read the balance and chart from one snapshot while requests finish concurrently.
  return db.transaction(
    async (tx) => {
      const [summary] = await tx
        .select({
          ...totals,
          balanceUsd: sql<string>`(${customers.openingBalanceUsd} - ${spend})::text`,
        })
        .from(customers)
        .leftJoin(clientKeys, eq(clientKeys.customerId, customers.id))
        .leftJoin(requests, eq(requests.clientKeyId, clientKeys.id))
        .where(eq(customers.id, customerId))
        .groupBy(customers.id);
      const days = await tx
        .select({ date, ...totals })
        .from(requests)
        .innerJoin(clientKeys, ownedKey(customerId))
        .where(
          and(
            gte(requests.startedAt, new Date(start)),
            lt(requests.startedAt, new Date(today + dayMs))
          )
        )
        .groupBy(date);
      const byDate = new Map(days.map((day) => [day.date, day]));
      const daily = Array.from({ length: numberOfDays }, (_, index) => {
        const day = new Date(start + index * dayMs).toISOString().slice(0, 10);
        return (
          byDate.get(day) ?? {
            date: day,
            requestCount: 0,
            unpricedCount: 0,
            inputTokens: "0",
            outputTokens: "0",
            spendUsd: "0",
          }
        );
      });
      return { ...requireRow(summary), daily };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" }
  );
};
