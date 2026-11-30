import { setTimeout as delay } from "node:timers/promises";

import { reportedAmounts } from ".";
import { createConnector } from "../connectors";
import type { Database } from "../db";
import type { DecryptCredential } from "../db/credentials";
import {
  findCredentialsWithPendingCharges,
  findUnsettledRequests,
  recordProviderCharge,
} from "../db/reconciliation";

export type BillingConnection = Awaited<
  ReturnType<typeof findCredentialsWithPendingCharges>
>[number];

const reconcile = async (
  db: Database,
  decrypt: DecryptCredential,
  { credential, provider }: BillingConnection,
  abort: AbortSignal
) => {
  const connector = createConnector(provider.kind, provider);
  if (!connector.readBilling) {
    return;
  }
  const billing = await connector.readBilling(decrypt(credential), abort);
  if (billing.kind === "retry") {
    return billing.retryAt;
  }
  const { charges } = billing;
  if (charges.size === 0 || abort.aborted) {
    return;
  }

  const rows = await findUnsettledRequests(db, credential.id, [
    ...charges.keys(),
  ]);
  for (const row of rows) {
    if (abort.aborted) {
      break;
    }
    const bill = row.upstreamId && charges.get(row.upstreamId);
    if (!bill || bill.modelId !== row.model) {
      continue;
    }
    const amounts = reportedAmounts(bill.purchaseUsd, row.markupBps);
    if (amounts) {
      // oxlint-disable-next-line no-await-in-loop -- Limit reconciliation to one write at a time.
      await recordProviderCharge(db, row, amounts);
    }
  }
};

// The background scan and concurrent completions share one receipt read per provider key.
export const sharedChargeLookup = (
  read: (connection: BillingConnection) => Promise<number | undefined>,
  abort: AbortSignal
) => {
  const active = new Map<string, Promise<void>>();
  const retryAt = new Map<string, number>();
  const lookup = (connection: BillingConnection) => {
    const { id } = connection.credential;
    if (abort.aborted || (retryAt.get(id) ?? 0) > Date.now()) {
      return Promise.resolve();
    }
    const existing = active.get(id);
    if (existing) {
      return existing;
    }

    retryAt.delete(id);
    const current = (async () => {
      try {
        const next = await read(connection);
        if (next !== undefined) {
          retryAt.set(id, next);
        }
      } catch {
        if (!abort.aborted) {
          retryAt.set(id, Date.now() + 1000);
          process.stderr.write(
            "Не удалось сверить журнал одного из подключений. Сверка будет повторена.\n"
          );
        }
      } finally {
        active.delete(id);
      }
    })();
    active.set(id, current);
    return current;
  };
  return { lookup, drain: () => Promise.all(active.values()) };
};

export const startReconciliation = (
  db: Database,
  decrypt: DecryptCredential
) => {
  const controller = new AbortController();
  const { signal } = controller;
  const { lookup, drain } = sharedChargeLookup(
    (connection) => reconcile(db, decrypt, connection, signal),
    signal
  );
  const scan = async () => {
    const pending = await findCredentialsWithPendingCharges(db);
    for (const connection of pending) {
      // oxlint-disable-next-line no-await-in-loop -- Reconcile one provider key at a time.
      await lookup(connection);
    }
  };
  let running: Promise<void> | undefined;
  const tick = () => {
    running ??= scan()
      .catch(() => {
        if (!signal.aborted) {
          process.stderr.write("Не удалось загрузить запросы для сверки.\n");
        }
      })
      .finally(() => {
        running = undefined;
      });
  };
  const timer = setInterval(tick, 20_000);
  tick();
  return {
    async settle(connection: BillingConnection) {
      // Slow receipt reads continue in the background after releasing the chat response.
      const deadline = new AbortController();
      try {
        await Promise.race([
          lookup(connection),
          delay(1000, undefined, { signal: deadline.signal }),
        ]);
      } finally {
        deadline.abort();
      }
    },
    async stop() {
      clearInterval(timer);
      controller.abort();
      await running;
      await drain();
    },
  };
};
