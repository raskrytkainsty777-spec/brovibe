import { and, desc, eq } from "drizzle-orm";
import type { Hono } from "hono";

import { connectorKinds } from "../../connectors";
import type { AppEnv } from "../../runtime/bindings";
import { providerConnectors } from "../../schema";
import {
  adminError,
  validateBody,
  requireRow,
  validateId,
} from "../shared/http";
import { createConnectorSchema, updateConnectorSchema } from "./validator";

export const registerConnectors = (app: Hono<AppEnv>) => {
  app.get("/connectors", async (context) => {
    const { db } = context.env;
    const items = await db
      .select()
      .from(providerConnectors)
      .orderBy(desc(providerConnectors.createdAt));
    return context.json({ items, kinds: connectorKinds });
  });
  app.post(
    "/connectors",
    validateBody(createConnectorSchema),
    async (context) => {
      const { db } = context.env;
      const input = context.req.valid("json");
      const [created] = await db
        .insert(providerConnectors)
        .values(input)
        .returning();
      return context.json(requireRow(created), 201);
    }
  );
  app.put(
    "/connectors/:id",
    validateId,
    validateBody(updateConnectorSchema),
    async (context) => {
      const { db } = context.env;
      const { id } = context.req.valid("param");
      const { version, ...settings } = context.req.valid("json");
      const [profile] = await db
        .select({ kind: providerConnectors.kind })
        .from(providerConnectors)
        .where(eq(providerConnectors.id, id));
      const { kind } = requireRow(profile);
      if (
        settings.accountingMode === "provider" &&
        !connectorKinds.some(
          (option) => option.id === kind && option.supportsBilling
        )
      ) {
        adminError(
          400,
          "invalid_input",
          "Это подключение не поддерживает сверку списаний."
        );
      }
      const [updated] = await db
        .update(providerConnectors)
        .set({ ...settings, version: version + 1 })
        .where(
          and(
            eq(providerConnectors.id, id),
            eq(providerConnectors.version, version)
          )
        )
        .returning();
      if (!updated) {
        adminError(
          409,
          "conflict",
          "Подключение изменилось. Откройте актуальные настройки."
        );
      }
      return context.json(updated);
    }
  );
};
