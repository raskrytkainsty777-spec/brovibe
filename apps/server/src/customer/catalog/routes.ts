import { and, eq, sql } from "drizzle-orm";
import type { Hono } from "hono";

import { latestTariff } from "../../db/routing";
import { models, providerConnectors, upstreamCredentials } from "../../schema";
import type { CustomerEnv } from "../env";

export const registerCustomerCatalog = (app: Hono<CustomerEnv>) => {
  app.get("/models", async (context) => {
    const { db } = context.env;
    const tariff = latestTariff(db, models.id).as("current_tariff");
    const rows = await db
      .select({
        id: models.externalId,
        name: models.name,
        pricePerMillionTokensUsd: sql<
          string | null
        >`case when ${providerConnectors.accountingMode} = 'weighted'
            then round(${tariff.rateUsd} * ${tariff.weight} * (1 + ${tariff.markupBps} / 10000::numeric), 12)
          end::text`,
      })
      .from(models)
      .innerJoinLateral(tariff, sql`true`)
      .innerJoin(
        upstreamCredentials,
        and(
          eq(upstreamCredentials.state, "active"),
          sql`${upstreamCredentials.catalog} ? ${models.externalId}`
        )
      )
      .innerJoin(
        providerConnectors,
        eq(upstreamCredentials.connectorId, providerConnectors.id)
      )
      .where(and(eq(models.approved, true), eq(models.enabled, true)))
      .orderBy(models.externalId);
    return context.json(rows);
  });
};
