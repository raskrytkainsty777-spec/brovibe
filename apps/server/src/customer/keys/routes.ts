import { and, desc, eq, sql } from "drizzle-orm";
import type { Hono } from "hono";

import { requireRow, validateBody, validateId } from "../../admin/shared/http";
import { issueClientKey, keyColumns } from "../../db/client-keys";
import { clientKeys } from "../../schema";
import type { CustomerEnv } from "../env";
import { createKeySchema } from "./validator";

export const registerCustomerKeys = (app: Hono<CustomerEnv>) => {
  app.get("/keys", async (context) => {
    const customer = context.get("customer");
    return context.json(
      await context.env.db
        .select(keyColumns)
        .from(clientKeys)
        .where(eq(clientKeys.customerId, customer.id))
        .orderBy(desc(clientKeys.createdAt))
    );
  });
  app.post("/keys", validateBody(createKeySchema), async (context) => {
    const customer = context.get("customer");
    const { name } = context.req.valid("json");
    const key = await issueClientKey(context.env.db, {
      name,
      ownerLabel: customer.email,
      customerId: customer.id,
    });
    return context.json(key, 201);
  });
  app.post("/keys/:id/revoke", validateId, async (context) => {
    const [key] = await context.env.db
      .update(clientKeys)
      .set({ revokedAt: sql`coalesce(${clientKeys.revokedAt}, now())` })
      .where(
        and(
          eq(clientKeys.id, context.req.valid("param").id),
          eq(clientKeys.customerId, context.get("customer").id)
        )
      )
      .returning(keyColumns);
    return context.json(requireRow(key));
  });
};
