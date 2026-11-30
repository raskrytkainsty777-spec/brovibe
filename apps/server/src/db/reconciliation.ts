import {
  and,
  eq,
  exists,
  getTableColumns,
  gt,
  inArray,
  isNotNull,
  isNull,
  ne,
  notBetween,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { Database } from "../db";
import { providerConnectors, requests, upstreamCredentials } from "../schema";
import { encryptedCredentialColumns } from "./credentials";

const otherRequest = alias(requests, "other_request");

const pendingBilling = and(
  eq(requests.accountingStatus, "needs_review"),
  eq(requests.source, "unknown"),
  eq(requests.accountingMode, "provider"),
  isNotNull(requests.upstreamRequestId)
);

export const findCredentialsWithPendingCharges = (db: Database) =>
  db
    .select({
      credential: encryptedCredentialColumns,
      provider: getTableColumns(providerConnectors),
    })
    .from(upstreamCredentials)
    .innerJoin(
      providerConnectors,
      eq(upstreamCredentials.connectorId, providerConnectors.id)
    )
    .where(
      exists(
        db
          .select({ id: requests.id })
          .from(requests)
          .where(
            and(
              eq(requests.upstreamCredentialId, upstreamCredentials.id),
              pendingBilling,
              or(
                isNull(requests.upstreamStatus),
                notBetween(requests.upstreamStatus, 400, 499),
                gt(requests.finishedAt, sql`now() - interval '5 minutes'`)
              )
            )
          )
      )
    );

export const findUnsettledRequests = (
  db: Database,
  credentialId: string,
  upstreamIds: string[]
) =>
  db
    .select({
      id: requests.id,
      markupBps: requests.markupBps,
      model: requests.externalModelId,
      upstreamId: requests.upstreamRequestId,
      version: requests.version,
    })
    .from(requests)
    .where(
      and(
        eq(requests.upstreamCredentialId, credentialId),
        pendingBilling,
        inArray(requests.upstreamRequestId, upstreamIds),
        // A receipt for an ambiguous supplier ID cannot be charged to two local requests.
        notExists(
          db
            .select({ id: otherRequest.id })
            .from(otherRequest)
            .where(
              and(
                eq(
                  otherRequest.upstreamCredentialId,
                  requests.upstreamCredentialId
                ),
                eq(otherRequest.upstreamRequestId, requests.upstreamRequestId),
                ne(otherRequest.id, requests.id)
              )
            )
        )
      )
    );

export const recordProviderCharge = (
  db: Database,
  row: { id: string; version: number },
  amounts: Pick<
    typeof requests.$inferSelect,
    "purchaseUsd" | "clientPriceUsd" | "markupUsd"
  >
) =>
  // Comparing the version protects a newer operator resolution.
  db
    .update(requests)
    .set({
      ...amounts,
      accountingStatus: "known",
      source: "reported",
      version: row.version + 1,
    })
    .where(
      and(
        eq(requests.id, row.id),
        eq(requests.version, row.version),
        pendingBilling
      )
    );
