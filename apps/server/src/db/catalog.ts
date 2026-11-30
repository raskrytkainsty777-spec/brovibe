import { and, eq, exists, isNull, ne } from "drizzle-orm";

import type { Database } from "../db";
import {
  models,
  providerConnectors,
  tariffVersions,
  upstreamCredentials,
} from "../schema";
import type { UpstreamCredential } from "./credentials";
import { catalogValue } from "./routing";

type CatalogSnapshot = Pick<UpstreamCredential, "id" | "testedAt">;

export const syncCatalogAndReadPublishedModels = (
  db: Database,
  credential: CatalogSnapshot,
  connectorVersion: number,
  ids: string[]
) => {
  const catalog = catalogValue(ids);
  const sameConfiguration = exists(
    db
      .select({ id: providerConnectors.id })
      .from(providerConnectors)
      .where(
        and(
          eq(providerConnectors.id, upstreamCredentials.connectorId),
          eq(providerConnectors.version, connectorVersion)
        )
      )
  );
  const currentCredential = and(
    sameConfiguration,
    eq(upstreamCredentials.id, credential.id),
    eq(upstreamCredentials.state, "active"),
    credential.testedAt
      ? eq(upstreamCredentials.testedAt, credential.testedAt)
      : isNull(upstreamCredentials.testedAt)
  );
  // PostgreSQL runs the conditional update in the same round trip as the publication read.
  const catalogUpdate = db.$with("catalog_update").as(
    db
      .update(upstreamCredentials)
      .set({ catalog })
      .where(and(currentCredential, ne(upstreamCredentials.catalog, catalog)))
      .returning({ id: upstreamCredentials.id })
  );
  const hasTariff = exists(
    db
      .select({ id: tariffVersions.id })
      .from(tariffVersions)
      .where(eq(tariffVersions.modelId, models.id))
  );
  return db
    .with(catalogUpdate)
    .select({ id: models.externalId })
    .from(models)
    .where(and(eq(models.approved, true), eq(models.enabled, true), hasTariff));
};
