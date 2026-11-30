import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import type { ConnectorName } from "./connectors";

const utc = (name: string) => timestamp(name, { withTimezone: true });
const amount = (name: string) => numeric(name, { precision: 30, scale: 12 });

export const credentialState = pgEnum("credential_state", [
  "draft",
  "tested",
  "active",
  "disabled",
]);
export const upstreamAccountingMode = pgEnum("upstream_accounting_mode", [
  "weighted",
  "manual",
  "provider",
]);
export const requestMode = pgEnum("request_mode", ["json", "sse"]);
export const deliveryStatus = pgEnum("delivery_status", [
  "in_progress",
  "completed",
  "failed",
  "cancelled",
  "interrupted",
]);
export const accountingStatus = pgEnum("accounting_status", [
  "pending",
  "known",
  "needs_review",
]);
export const accountingSource = pgEnum("accounting_source", [
  "unknown",
  "reported",
  "calculated",
  "manual",
]);

export const customers = pgTable("customers", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  openingBalanceUsd: amount("opening_balance_usd").default("0").notNull(),
  createdAt: utc("created_at").defaultNow().notNull(),
});

export const customerSessions = pgTable(
  "customer_sessions",
  {
    secretHash: text("secret_hash").primaryKey(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id),
    expiresAt: utc("expires_at").notNull(),
  },
  (table) => [index("customer_sessions_expiry_idx").on(table.expiresAt)]
);

export const clientKeys = pgTable(
  "client_keys",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    customerId: uuid("customer_id").references(() => customers.id),
    ownerLabel: text("owner_label").notNull(),
    name: text("name").notNull(),
    prefix: text("prefix").notNull(),
    secretHash: text("secret_hash").notNull().unique(),
    createdAt: utc("created_at").defaultNow().notNull(),
    revokedAt: utc("revoked_at"),
  },
  (table) => [
    index("client_keys_customer_idx").on(table.customerId),
    index("client_keys_owner_idx").on(table.ownerLabel),
    check(
      "client_keys_labels_check",
      sql`length(trim(${table.ownerLabel})) > 0 and length(trim(${table.name})) > 0`
    ),
  ]
);

export const providerConnectors = pgTable("provider_connectors", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  kind: text("kind").$type<ConnectorName>().notNull(),
  baseUrl: text("base_url").notNull(),
  accountingMode: upstreamAccountingMode("accounting_mode").notNull(),
  requestIdHeader: text("request_id_header").notNull(),
  weightedUnitsHeader: text("weighted_units_header").notNull(),
  weightedUnitsJsonFinal: boolean("weighted_units_json_final").notNull(),
  weightedUnitsSseFinal: boolean("weighted_units_sse_final").notNull(),
  headersTimeoutMs: integer("headers_timeout_ms").notNull(),
  idleTimeoutMs: integer("idle_timeout_ms").notNull(),
  version: integer("version").default(1).notNull(),
  createdAt: utc("created_at").defaultNow().notNull(),
});

export const upstreamCredentials = pgTable(
  "upstream_credentials",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    connectorId: uuid("connector_id").references(() => providerConnectors.id),
    mask: text("mask").notNull(),
    ciphertext: text("ciphertext").notNull(),
    nonce: text("nonce").notNull().unique(),
    tag: text("tag").notNull(),
    state: credentialState("state").default("draft").notNull(),
    testResult: text("test_result"),
    testedAt: utc("tested_at"),
    catalog: jsonb("catalog").$type<string[]>().default([]).notNull(),
    createdAt: utc("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("upstream_one_active_idx")
      .on(table.state)
      .where(sql`${table.state} = 'active'`),
    check(
      "upstream_active_connector_check",
      sql`${table.state} <> 'active' or ${table.connectorId} is not null`
    ),
    check(
      "upstream_catalog_check",
      sql`jsonb_typeof(${table.catalog}) = 'array'`
    ),
  ]
);

export const models = pgTable(
  "models",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    externalId: text("external_id").notNull().unique(),
    name: text("name").notNull(),
    approved: boolean("approved").default(false).notNull(),
    enabled: boolean("enabled").default(false).notNull(),
    updatedAt: utc("updated_at").defaultNow().notNull(),
  },
  (table) => [
    check(
      "models_publication_check",
      sql`not ${table.enabled} or ${table.approved}`
    ),
  ]
);

export const tariffVersions = pgTable(
  "tariff_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    modelId: uuid("model_id")
      .notNull()
      .references(() => models.id),
    version: integer("version").notNull(),
    rateUsd: amount("rate_usd").notNull(),
    weight: amount("weight").notNull(),
    markupBps: integer("markup_bps").notNull(),
    basis: text("basis").notNull(),
    createdAt: utc("created_at").defaultNow().notNull(),
  },
  (table) => [
    unique("tariff_versions_model_version_key").on(
      table.modelId,
      table.version
    ),
    check(
      "tariff_values_check",
      sql`${table.version} > 0 and ${table.rateUsd} >= 0 and ${table.weight} > 0 and ${table.markupBps} >= 0 and length(trim(${table.basis})) > 0`
    ),
  ]
);

export const requests = pgTable(
  "requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientKeyId: uuid("client_key_id")
      .notNull()
      .references(() => clientKeys.id),
    upstreamCredentialId: uuid("upstream_credential_id")
      .notNull()
      .references(() => upstreamCredentials.id),
    modelId: uuid("model_id")
      .notNull()
      .references(() => models.id),
    tariffVersionId: uuid("tariff_version_id")
      .notNull()
      .references(() => tariffVersions.id),
    externalModelId: text("external_model_id").notNull(),
    rateUsd: amount("rate_usd").notNull(),
    weight: amount("weight").notNull(),
    markupBps: integer("markup_bps").notNull(),
    mode: requestMode("mode").notNull(),
    accountingMode: upstreamAccountingMode("accounting_mode"),
    startedAt: utc("started_at").defaultNow().notNull(),
    finishedAt: utc("finished_at"),
    deliveryStatus: deliveryStatus("delivery_status")
      .default("in_progress")
      .notNull(),
    clientStatus: integer("client_status"),
    upstreamStatus: integer("upstream_status"),
    failureReason: text("failure_reason"),
    upstreamRequestId: text("upstream_request_id"),
    inputTokens: bigint("input_tokens", { mode: "number" }),
    outputTokens: bigint("output_tokens", { mode: "number" }),
    weightedUnits: amount("weighted_units"),
    accountingStatus: accountingStatus("accounting_status")
      .default("pending")
      .notNull(),
    source: accountingSource("source").default("unknown").notNull(),
    purchaseUsd: amount("purchase_usd"),
    clientPriceUsd: amount("client_price_usd"),
    markupUsd: amount("markup_usd"),
    resolutionBasis: text("resolution_basis"),
    resolutionReference: text("resolution_reference"),
    resolvedBy: text("resolved_by"),
    resolvedAt: utc("resolved_at"),
    previousPurchaseUsd: amount("previous_purchase_usd"),
    version: integer("version").default(1).notNull(),
  },
  (table) => [
    index("requests_time_idx").on(table.startedAt, table.id),
    index("requests_client_time_idx").on(table.clientKeyId, table.startedAt),
    index("requests_model_time_idx").on(table.modelId, table.startedAt),
    index("requests_upstream_id_idx").on(
      table.upstreamCredentialId,
      table.upstreamRequestId
    ),
    index("requests_reconciliation_idx")
      .on(table.startedAt, table.id)
      .where(sql`${table.accountingStatus} = 'needs_review'`),
    check(
      "requests_usage_check",
      sql`${table.inputTokens} between 0 and 9007199254740991 and ${table.outputTokens} between 0 and 9007199254740991 and ${table.weightedUnits} >= 0`
    ),
    check(
      "requests_tariff_check",
      sql`${table.rateUsd} >= 0 and ${table.weight} > 0 and ${table.markupBps} >= 0 and ${table.version} > 0`
    ),
    check(
      "requests_money_check",
      sql`(${table.accountingStatus} = 'known' and ${table.source} <> 'unknown' and ${table.purchaseUsd} is not null and ${table.purchaseUsd} >= 0 and ${table.clientPriceUsd} is not null and ${table.markupUsd} is not null and ${table.markupUsd} >= 0 and ${table.clientPriceUsd} = ${table.purchaseUsd} + ${table.markupUsd}) or (${table.accountingStatus} <> 'known' and ${table.source} = 'unknown' and ${table.purchaseUsd} is null and ${table.clientPriceUsd} is null and ${table.markupUsd} is null)`
    ),
  ]
);

export const adminSessions = pgTable(
  "admin_sessions",
  {
    secretHash: text("secret_hash").primaryKey(),
    createdAt: utc("created_at").defaultNow().notNull(),
    expiresAt: utc("expires_at").notNull(),
    revokedAt: utc("revoked_at"),
  },
  (table) => [index("admin_sessions_expiry_idx").on(table.expiresAt)]
);
