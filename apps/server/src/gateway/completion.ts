import { and, eq, sql } from "drizzle-orm";

import { calculateAccounting } from "../accounting";
import type { UsageEvidence } from "../accounting";
import type { ChatExchange } from "../connectors/contracts";
import type { Database } from "../db";
import type { ChatInput } from "../protocol/openai/schemas/chat-input";
import { requests } from "../schema";
import { relayCompletion } from "./completion-stream";
import {
  billingUnavailable,
  errorResponse,
  requestOutcome,
  transportError,
} from "./errors";
import type { GatewayOptions } from "./options";
import type { AcceptedChat } from "./routing";

export type Delivery = Exclude<
  typeof requests.$inferSelect.deliveryStatus,
  "in_progress"
>;
export type Finish = (
  deliveryStatus: Delivery,
  status: number | null,
  reason?: string
) => Promise<void>;

interface ProxyOptions {
  accepted: AcceptedChat;
  chat: ChatInput;
  client: AbortSignal;
  config: GatewayOptions;
  db: Database;
  shutdown?: AbortSignal;
}

export const proxyCompletion = async (options: ProxyOptions) => {
  const { accepted, chat, client, config, db, shutdown } = options;
  const { credential, id, provider, tariff } = accepted;
  const signal = shutdown ? AbortSignal.any([client, shutdown]) : client;
  let exchange: ChatExchange | undefined;
  let evidence: UsageEvidence = {};
  let resolution: Promise<void> | undefined;
  const finish: Finish = (deliveryStatus, clientStatus, failureReason) => {
    resolution ??= (async () => {
      try {
        await db
          .update(requests)
          .set({
            ...calculateAccounting(tariff, evidence, provider.accountingMode),
            clientStatus,
            deliveryStatus,
            failureReason,
            finishedAt: new Date(),
            version: sql`${requests.version} + 1`,
          })
          .where(
            and(
              eq(requests.id, id),
              eq(requests.deliveryStatus, "in_progress"),
              eq(requests.accountingStatus, "pending")
            )
          );
        if (
          accepted.customerId &&
          provider.accountingMode === "provider" &&
          exchange?.requestId
        ) {
          await config.settleCharge?.({ credential, provider });
        }
      } catch {
        process.stderr.write(`Failed to store gateway outcome for ${id}.\n`);
        if (accepted.customerId && deliveryStatus === "completed") {
          throw billingUnavailable();
        }
      }
    })();
    return resolution;
  };

  try {
    exchange = await config
      .connect(provider.kind, provider)
      .openChat(
        config.decryptCredential(credential),
        chat,
        signal,
        accepted.customerId !== null
      );

    evidence.weightedUnits = exchange.weightedUnits;
    // Store the provider reference before reading the body so a crash remains reconcilable.
    await db
      .update(requests)
      .set({
        upstreamRequestId: exchange.requestId,
        upstreamStatus: exchange.status,
      })
      .where(
        and(eq(requests.id, id), eq(requests.deliveryStatus, "in_progress"))
      );

    const completion = await exchange.read();
    if (completion.kind === "sse") {
      return relayCompletion({
        delivery: completion,
        client,
        abortUpstream: exchange.abort,
        finish,
        id,
        recordUsage(usage) {
          evidence = { ...evidence, ...usage };
        },
        shutdown,
      });
    }
    evidence = { ...evidence, ...completion.usage };
    await finish("completed", 200);
    return new Response(completion.body, {
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "application/json",
        "X-Request-Id": id,
      },
    });
  } catch (error_) {
    exchange?.abort();
    const { delivery, error } = requestOutcome(
      transportError(error_),
      client,
      shutdown
    );
    if (!resolution) {
      await finish(delivery, error.status, error.code);
    }
    return errorResponse(error, id);
  } finally {
    if (resolution) {
      exchange?.abort();
    }
  }
};
