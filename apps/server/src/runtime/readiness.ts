import { eq, sql } from "drizzle-orm";
import { bigint, pgSchema } from "drizzle-orm/pg-core";

import journal from "../../drizzle/meta/_journal.json";
import type { Database } from "../db";
import { requests } from "../schema";

// Drizzle's migrator owns this table. Keep it outside the application schema.
const migrations = pgSchema("drizzle").table("__drizzle_migrations", {
  createdAt: bigint("created_at", { mode: "number" }),
});
const latestMigration = journal.entries.at(-1)?.when;

export const assertReady = async (db: Database) => {
  if (latestMigration === undefined) {
    throw new Error("В комплекте приложения нет миграций PostgreSQL.");
  }
  const [migration] = await db
    .select({ createdAt: migrations.createdAt })
    .from(migrations)
    .where(eq(migrations.createdAt, latestMigration))
    .limit(1);
  if (!migration) {
    throw new Error("Схема PostgreSQL требует миграции.");
  }
};

export const recoverInterruptedRequests = async (db: Database) => {
  // A crashed request may already have accounting evidence. Preserve its status.
  await db
    .update(requests)
    .set({
      deliveryStatus: "interrupted",
      finishedAt: new Date(),
      failureReason: "server_restarted",
      accountingStatus: sql`case when ${requests.accountingStatus} = 'pending' then 'needs_review'::accounting_status else ${requests.accountingStatus} end`,
      version: sql`${requests.version} + 1`,
    })
    .where(eq(requests.deliveryStatus, "in_progress"));
};
