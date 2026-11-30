import { desc, eq, sql } from "drizzle-orm";
import type { Hono } from "hono";

import { issueClientKey, keyColumns } from "../../db/client-keys";
import type { AppEnv } from "../../runtime/bindings";
import { clientKeys } from "../../schema";
import { validateBody, requireRow, validateId } from "../shared/http";
import { createClientKeySchema } from "./validator";

const clientColumns = {
  ...keyColumns,
  ownerLabel: clientKeys.ownerLabel,
};

export const registerClientKeys = (app: Hono<AppEnv>) => {
  app.get("/client-keys", async (context) =>
    context.json(
      await context.env.db
        .select(clientColumns)
        .from(clientKeys)
        .orderBy(desc(clientKeys.createdAt))
    )
  );
  app.post(
    "/client-keys",
    validateBody(createClientKeySchema),
    async (context) => {
      const { db } = context.env;
      const input = context.req.valid("json");
      const key = await issueClientKey(db, input);
      return context.json({ ...key, ownerLabel: input.ownerLabel }, 201);
    }
  );
  app.post("/client-keys/:id/revoke", validateId, async (context) => {
    const { db } = context.env;
    const [key] = await db
      .update(clientKeys)
      // Keep the original revocation timestamp when the operator retries.
      .set({ revokedAt: sql`coalesce(${clientKeys.revokedAt}, now())` })
      .where(eq(clientKeys.id, context.req.valid("param").id))
      .returning(clientColumns);
    return context.json(requireRow(key));
  });
};
