import { and, eq, getTableColumns, gte, lt, sql } from "drizzle-orm";

import type { Database } from "../../db";
import { cursorTime } from "../../journal/pagination";
import {
  clientKeys,
  models,
  requests,
  tariffVersions,
  upstreamCredentials,
} from "../../schema";
import { adminError } from "../shared/http";
import type { JournalFilters } from "./validator";

const normalizedUtc = (value: string) => {
  const fraction = value.split(".")[1]?.slice(0, -1) ?? "";
  return `${new Date(value).toISOString().slice(0, 20)}${fraction.padEnd(6, "0")}Z`;
};

export const filterConditions = (values: JournalFilters) => {
  const from = values.from ? normalizedUtc(values.from) : null;
  const to = values.to ? normalizedUtc(values.to) : null;
  if (from && to && from >= to) {
    adminError(400, "invalid_input", "Конец периода должен быть позже начала.");
  }
  return and(
    from ? gte(requests.startedAt, sql`${from}::timestamptz`) : undefined,
    to ? lt(requests.startedAt, sql`${to}::timestamptz`) : undefined,
    values.clientKeyId
      ? eq(requests.clientKeyId, values.clientKeyId)
      : undefined,
    values.modelId ? eq(requests.modelId, values.modelId) : undefined,
    values.deliveryStatus
      ? eq(requests.deliveryStatus, values.deliveryStatus)
      : undefined,
    values.accountingStatus
      ? eq(requests.accountingStatus, values.accountingStatus)
      : undefined,
    values.source ? eq(requests.source, values.source) : undefined
  );
};

export const requestRows = (db: Database) =>
  db
    .select({
      ...getTableColumns(requests),
      cursorTime,
      clientKeyName: clientKeys.name,
      clientOwnerLabel: clientKeys.ownerLabel,
      clientKeyPrefix: clientKeys.prefix,
      upstreamKeyName: upstreamCredentials.name,
      upstreamKeyMask: upstreamCredentials.mask,
      modelName: models.name,
      tariffVersion: tariffVersions.version,
      tariffEvidence: tariffVersions.basis,
    })
    .from(requests)
    .innerJoin(clientKeys, eq(requests.clientKeyId, clientKeys.id))
    .innerJoin(
      upstreamCredentials,
      eq(requests.upstreamCredentialId, upstreamCredentials.id)
    )
    .innerJoin(models, eq(requests.modelId, models.id))
    .innerJoin(tariffVersions, eq(requests.tariffVersionId, tariffVersions.id));

export const requestDto = (
  row: Awaited<ReturnType<typeof requestRows>>[number]
) => {
  const {
    cursorTime: _cursorTime,
    accountingMode: _accountingMode,
    rateUsd,
    purchaseUsd,
    clientPriceUsd,
    markupUsd,
    resolutionBasis,
    previousPurchaseUsd,
    ...rest
  } = row;
  const durationMs = row.finishedAt
    ? Math.max(0, row.finishedAt.getTime() - row.startedAt.getTime())
    : null;
  return {
    ...rest,
    durationMs,
    rate: rateUsd,
    cost: purchaseUsd,
    price: clientPriceUsd,
    markup: markupUsd,
    resolutionEvidence: resolutionBasis,
    previousCost: previousPurchaseUsd,
  };
};
