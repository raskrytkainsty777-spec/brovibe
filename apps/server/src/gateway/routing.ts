import { randomUUID } from "node:crypto";

import { and, eq, getTableColumns, isNull } from "drizzle-orm";

import type { TariffSnapshot } from "../accounting";
import type { Database } from "../db";
import { latestTariff, sharedRoutingLock } from "../db/routing";
import type { ChatInput } from "../protocol/openai/schemas/chat-input";
import {
  clientKeys,
  models,
  providerConnectors,
  requests,
  upstreamCredentials,
} from "../schema";
import { noClient, noModel, noUpstream } from "./errors";

export interface AcceptedChat {
  customerId: string | null;
  credential: typeof upstreamCredentials.$inferSelect;
  id: string;
  provider: typeof providerConnectors.$inferSelect;
  tariff: TariffSnapshot;
}

export const registerChat = (
  db: Database,
  clientKeyId: string,
  chat: ChatInput
) =>
  db.transaction(async (tx) => {
    // Key rotation and publication changes must finish before a new snapshot is taken.
    await tx.execute(sharedRoutingLock);
    const client = and(
      eq(clientKeys.id, clientKeyId),
      isNull(clientKeys.revokedAt)
    );
    const [route] = await tx
      .select({
        credential: getTableColumns(upstreamCredentials),
        customerId: clientKeys.customerId,
        modelId: models.id,
        provider: getTableColumns(providerConnectors),
      })
      .from(upstreamCredentials)
      .innerJoin(
        providerConnectors,
        eq(upstreamCredentials.connectorId, providerConnectors.id)
      )
      .innerJoin(clientKeys, client)
      .innerJoin(
        models,
        and(
          eq(models.externalId, chat.model),
          eq(models.approved, true),
          eq(models.enabled, true)
        )
      )
      .where(eq(upstreamCredentials.state, "active"))
      .for("share", { of: [upstreamCredentials, clientKeys, models] });

    if (!route) {
      const [availability] = await tx
        .select({ clientKeyId: clientKeys.id })
        .from(upstreamCredentials)
        .leftJoin(clientKeys, client)
        .where(eq(upstreamCredentials.state, "active"));
      if (!availability) {
        return noUpstream();
      }
      return availability.clientKeyId ? noModel() : noClient();
    }
    const { credential, customerId, modelId, provider } = route;
    if (!credential.catalog.includes(chat.model)) {
      return noModel();
    }

    // Read the tariff after acquiring the model lock to see a concurrent edit that just committed.
    const [tariff] = await latestTariff(tx, modelId);
    if (!tariff) {
      return noModel();
    }
    const id = randomUUID();
    await tx.insert(requests).values({
      clientKeyId,
      externalModelId: chat.model,
      id,
      markupBps: tariff.markupBps,
      accountingMode: provider.accountingMode,
      mode: chat.stream ? "sse" : "json",
      modelId,
      rateUsd: tariff.rateUsd,
      tariffVersionId: tariff.id,
      upstreamCredentialId: credential.id,
      weight: tariff.weight,
    });
    return {
      credential,
      customerId,
      id,
      provider,
      tariff,
    } satisfies AcceptedChat;
  });
