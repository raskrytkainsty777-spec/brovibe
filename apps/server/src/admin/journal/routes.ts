import { zValidator } from "@hono/zod-validator";
import { and, count, desc, eq, sql, sum } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { Hono } from "hono";

import { pricePurchase } from "../../accounting";
import { beforeCursor, requestPage } from "../../journal/pagination";
import type { AppEnv } from "../../runtime/bindings";
import { requests } from "../../schema";
import {
  adminError,
  validateBody,
  requireRow,
  validateId,
} from "../shared/http";
import { filterConditions, requestDto, requestRows } from "./query";
import {
  resolutionSchema,
  journalFilterSchema,
  journalPageSchema,
} from "./validator";

// PostgreSQL FILTER computes each subtotal in the same scan.
const countWhen = (where: SQL) =>
  sql<number>`${count()} filter (where ${where})`.mapWith(Number);

const summedAmounts = (where: SQL | undefined) => ({
  cost: sql<string>`coalesce(${sum(requests.purchaseUsd)} filter (where ${where}), 0)::text`,
  price: sql<string>`coalesce(${sum(requests.clientPriceUsd)} filter (where ${where}), 0)::text`,
  markup: sql<string>`coalesce(${sum(requests.markupUsd)} filter (where ${where}), 0)::text`,
});

const validateJournalPage = zValidator("query", journalPageSchema, (result) => {
  if (!result.success) {
    const isPaginationError = result.error.issues.some(
      ({ path: [field] }) => field === "limit" || field === "cursor"
    );
    adminError(
      400,
      "invalid_input",
      isPaginationError
        ? "Неверная страница журнала."
        : "Проверьте фильтры журнала и даты UTC."
    );
  }
});
const validateJournalFilters = zValidator(
  "query",
  journalFilterSchema,
  (result) => {
    if (!result.success) {
      adminError(400, "invalid_input", "Проверьте фильтры журнала и даты UTC.");
    }
  }
);

export const registerJournal = (app: Hono<AppEnv>, username: string) => {
  app.get("/requests", validateJournalPage, async (context) => {
    const { db } = context.env;
    const query = context.req.valid("query");
    const { cursor, limit } = query;
    const rows = await requestRows(db)
      .where(and(filterConditions(query), beforeCursor(cursor)))
      .orderBy(desc(requests.startedAt), desc(requests.id))
      .limit(limit + 1);
    const { items, nextCursor } = requestPage(rows, limit);
    return context.json({ items: items.map(requestDto), nextCursor });
  });

  app.get("/requests/:id", validateId, async (context) => {
    const { db } = context.env;
    const { id } = context.req.valid("param");
    const [row] = await requestRows(db).where(eq(requests.id, id));
    return context.json(requestDto(requireRow(row)));
  });

  app.post(
    "/requests/:id/resolve",
    validateId,
    validateBody(resolutionSchema),
    async (context) => {
      const { db } = context.env;
      const { id } = context.req.valid("param");
      const input = context.req.valid("json");
      await db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(requests)
          .where(eq(requests.id, id))
          .for("update");
        const request = requireRow(row);
        if (
          request.version !== input.version ||
          request.accountingStatus === "pending" ||
          (request.source !== "unknown" && request.source !== "calculated")
        ) {
          adminError(
            409,
            "conflict",
            "Запрос уже изменился или сверка недоступна. Обновите карточку."
          );
        }
        let amounts: ReturnType<typeof pricePurchase>;
        try {
          amounts = pricePurchase(input.cost, request.markupBps);
        } catch (error) {
          if (error instanceof RangeError) {
            adminError(
              400,
              "invalid_input",
              "Итоговая сумма выходит за допустимый диапазон."
            );
          }
          throw error;
        }
        await tx
          .update(requests)
          .set({
            ...amounts,
            accountingStatus: "known",
            source: "manual",
            version: input.version + 1,
            resolutionBasis: input.evidence,
            resolutionReference: input.reference,
            resolvedBy: username,
            resolvedAt: new Date(),
            previousPurchaseUsd: request.purchaseUsd,
          })
          .where(eq(requests.id, id));
      });
      const [row] = await requestRows(db).where(eq(requests.id, id));
      return context.json(requestDto(requireRow(row)));
    }
  );

  app.get("/summary", validateJournalFilters, async (context) => {
    const { db } = context.env;
    const known = eq(requests.accountingStatus, "known");
    const [row] = await db
      .select({
        count: count(),
        needsReview: countWhen(eq(requests.accountingStatus, "needs_review")),
        sources: {
          reported: countWhen(eq(requests.source, "reported")),
          calculated: countWhen(eq(requests.source, "calculated")),
          manual: countWhen(eq(requests.source, "manual")),
          unknown: countWhen(eq(requests.source, "unknown")),
        },
        known: summedAmounts(known),
        calculated: summedAmounts(
          and(known, eq(requests.source, "calculated"))
        ),
      })
      .from(requests)
      .where(filterConditions(context.req.valid("query")));
    return context.json(requireRow(row));
  });
};
