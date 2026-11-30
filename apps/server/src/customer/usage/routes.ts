import { zValidator } from "@hono/zod-validator";
import { and, desc, eq, gt } from "drizzle-orm";
import type { Hono } from "hono";

import { adminError } from "../../admin/shared/http";
import {
  beforeCursor,
  cursorTime,
  requestPage,
} from "../../journal/pagination";
import { clientKeys, requests } from "../../schema";
import type { CustomerEnv } from "../env";
import { ownedKey, readUsage } from "./query";
import { usagePageSchema } from "./validator";

const validatePage = zValidator("query", usagePageSchema, (result) => {
  if (!result.success) {
    adminError(
      400,
      "invalid_input",
      "Проверьте ID запроса и параметры страницы."
    );
  }
});

export const registerCustomerUsage = (app: Hono<CustomerEnv>) => {
  app.get("/usage", async (context) =>
    context.json(await readUsage(context.env.db, context.get("customer").id))
  );

  app.get("/requests", validatePage, async (context) => {
    const { limit, cursor, requestId, chargesOnly } =
      context.req.valid("query");
    const rows = await context.env.db
      .select({
        id: requests.id,
        model: requests.externalModelId,
        keyName: clientKeys.name,
        startedAt: requests.startedAt,
        deliveryStatus: requests.deliveryStatus,
        inputTokens: requests.inputTokens,
        outputTokens: requests.outputTokens,
        priceUsd: requests.clientPriceUsd,
        cursorTime,
      })
      .from(requests)
      .innerJoin(clientKeys, ownedKey(context.get("customer").id))
      .where(
        and(
          requestId ? eq(requests.id, requestId) : undefined,
          chargesOnly ? gt(requests.clientPriceUsd, "0") : undefined,
          beforeCursor(cursor)
        )
      )
      .orderBy(desc(requests.startedAt), desc(requests.id))
      .limit(limit + 1);
    const { items, nextCursor } = requestPage(rows, limit);
    return context.json({
      items: items.map(({ cursorTime: _cursorTime, ...row }) => row),
      nextCursor,
    });
  });
};
