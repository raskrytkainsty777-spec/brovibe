import { desc, eq, sql } from "drizzle-orm";

import type { Database } from "../db";
import type { models } from "../schema";
import { tariffVersions } from "../schema";

// Route selection and operator updates share this transaction lock.
export const routingLock = sql`select pg_advisory_xact_lock(72261430)`;
export const sharedRoutingLock = sql`select pg_advisory_xact_lock_shared(72261430)`;

// Bind as text because Bun SQL serializes JSONB parameters itself.
export const catalogValue = (ids: string[]) =>
  sql<string[]>`${JSON.stringify(ids)}::text::jsonb`;

export const latestTariff = (
  db: Pick<Database, "select">,
  modelId: string | typeof models.id
) =>
  db
    .select()
    .from(tariffVersions)
    .where(eq(tariffVersions.modelId, modelId))
    .orderBy(desc(tariffVersions.version))
    .limit(1);
