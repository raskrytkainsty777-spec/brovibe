import { desc, eq, sql } from "drizzle-orm";
import type { Hono } from "hono";

import type { Database } from "../../db";
import { latestTariff, routingLock } from "../../db/routing";
import type { AppEnv } from "../../runtime/bindings";
import { models, tariffVersions, upstreamCredentials } from "../../schema";
import {
  adminError,
  validateBody,
  requireRow,
  validateId,
} from "../shared/http";
import {
  createModelSchema,
  updateModelSchema,
  createTariffSchema,
} from "./validator";

const tariffDto = (row: typeof tariffVersions.$inferSelect) => {
  const { rateUsd, basis, ...tariff } = row;
  return { ...tariff, rate: rateUsd, evidence: basis };
};

const requireCatalogModel = async (
  db: Pick<Database, "select">,
  modelId: string
) => {
  const [key] = await db
    .select({ catalog: upstreamCredentials.catalog })
    .from(upstreamCredentials)
    .where(eq(upstreamCredentials.state, "active"));
  if (!key?.catalog.includes(modelId)) {
    adminError(
      409,
      "model_unavailable",
      "Модель отсутствует в каталоге активного ключа."
    );
  }
};

export const registerModels = (app: Hono<AppEnv>) => {
  app.get("/models", async (context) => {
    const { db } = context.env;
    const tariff = latestTariff(db, models.id).as("latest_tariff");
    const rows = await db
      .select()
      .from(models)
      .leftJoinLateral(tariff, sql`true`)
      .orderBy(models.externalId);
    return context.json(
      rows.map(({ models: model, latest_tariff: current }) => ({
        ...model,
        tariff: current && tariffDto(current),
      }))
    );
  });
  app.post("/models", validateBody(createModelSchema), async (context) => {
    const { db } = context.env;
    const input = context.req.valid("json");
    const model = await db.transaction(async (tx) => {
      await tx.execute(routingLock);
      await requireCatalogModel(tx, input.externalId);
      const [row] = await tx
        .insert(models)
        .values(input)
        .onConflictDoNothing()
        .returning();
      if (!row) {
        adminError(409, "conflict", "Модель уже добавлена.");
      }
      return row;
    });
    return context.json({ ...model, tariff: null }, 201);
  });
  app.put(
    "/models/:id",
    validateId,
    validateBody(updateModelSchema),
    async (context) => {
      const { db } = context.env;
      const { id } = context.req.valid("param");
      const input = context.req.valid("json");
      const model = await db.transaction(async (tx) => {
        await tx.execute(routingLock);
        const [existing] = await tx
          .select()
          .from(models)
          .where(eq(models.id, id))
          .for("update");
        const row = requireRow(existing);
        const [tariff] = await latestTariff(tx, id);
        if (input.enabled) {
          if (!tariff) {
            adminError(
              409,
              "tariff_required",
              "Сначала сохраните тариф модели."
            );
          }
          if (!input.approved) {
            adminError(400, "invalid_input", "Для публикации одобрите модель.");
          }
          await requireCatalogModel(tx, row.externalId);
        }
        const [updated] = await tx
          .update(models)
          .set({ ...input, updatedAt: new Date() })
          .where(eq(models.id, id))
          .returning();
        return {
          ...requireRow(updated),
          tariff: tariff ? tariffDto(tariff) : null,
        };
      });
      return context.json(model);
    }
  );
  app.get("/models/:id/tariffs", validateId, async (context) => {
    const { db } = context.env;
    const { id } = context.req.valid("param");
    const [model] = await db
      .select({ id: models.id })
      .from(models)
      .where(eq(models.id, id));
    requireRow(model);
    const tariffs = await db
      .select()
      .from(tariffVersions)
      .where(eq(tariffVersions.modelId, id))
      .orderBy(desc(tariffVersions.version));
    return context.json(tariffs.map(tariffDto));
  });
  app.post(
    "/models/:id/tariffs",
    validateId,
    validateBody(createTariffSchema),
    async (context) => {
      const { db } = context.env;
      const modelId = context.req.valid("param").id;
      const input = context.req.valid("json");
      const tariff = await db.transaction(async (tx) => {
        const [model] = await tx
          .select({ id: models.id })
          .from(models)
          .where(eq(models.id, modelId))
          .for("update");
        requireRow(model);
        const [previous] = await latestTariff(tx, modelId);
        if ((previous?.version ?? 0) !== input.version) {
          adminError(409, "conflict", "Тариф уже изменился. Обновите форму.");
        }
        const [created] = await tx
          .insert(tariffVersions)
          .values({
            modelId,
            version: input.version + 1,
            rateUsd: input.rate,
            weight: input.weight,
            markupBps: input.markupBps,
            basis: input.evidence,
          })
          .returning();
        await tx
          .update(models)
          .set({ updatedAt: new Date() })
          .where(eq(models.id, modelId));
        return tariffDto(requireRow(created));
      });
      return context.json(tariff, 201);
    }
  );
};
