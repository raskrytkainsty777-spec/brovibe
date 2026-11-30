import { startReconciliation } from "./accounting/reconciliation";
import { loadConfig } from "./config";
import { connectDatabase } from "./db";
import { createApp } from "./runtime/app";
import { assertReady, recoverInterruptedRequests } from "./runtime/readiness";

const start = async () => {
  let config: Awaited<ReturnType<typeof loadConfig>>;
  try {
    config = await loadConfig();
  } catch (error) {
    process.stderr.write(
      `${error instanceof Error ? error.message : "Не удалось прочитать настройки."}\n`
    );
    process.exitCode = 1;
    return;
  }

  const db = connectDatabase(config.databaseUrl);
  try {
    await assertReady(db);
    await recoverInterruptedRequests(db);
  } catch {
    process.stderr.write(
      "PostgreSQL недоступен или обязательная миграция не применена.\n"
    );
    await db.$client.close({ timeout: 2 });
    process.exitCode = 1;
    return;
  }

  const shutdown = new AbortController();
  const accounting = startReconciliation(db, config.decryptCredential);
  let server: Bun.Server<undefined>;
  try {
    const app = createApp(config, shutdown.signal, accounting.settle);
    server = Bun.serve({
      port: config.port,
      hostname: "0.0.0.0",
      idleTimeout: 0,
      maxRequestBodySize: 2 * 1024 * 1024,
      fetch: (request, bunServer) =>
        app.fetch(request, { db, server: bunServer }),
    });
  } catch (error) {
    await accounting.stop();
    await db.$client.close({ timeout: 2 });
    throw error;
  }
  process.stdout.write(`BroVibe запущен на порту ${server.port}.\n`);

  const stop = async () => {
    // Give active streams time to finish, then allow two seconds to record aborts.
    const cancel = setTimeout(() => shutdown.abort(), 10_000);
    const force = setTimeout(() => {
      void server.stop(true);
    }, 12_000);
    try {
      await server.stop(false);
    } finally {
      clearTimeout(cancel);
      clearTimeout(force);
      try {
        await accounting.stop();
      } finally {
        await db.$client.close({ timeout: 2 });
      }
    }
  };

  let stopping = false;
  const onSignal = () => {
    if (stopping) {
      return;
    }
    stopping = true;
    stop().catch(() => {
      process.stderr.write("Не удалось завершить работу штатно.\n");
      process.exitCode = 1;
    });
  };
  process.once("SIGTERM", onSignal);
  process.once("SIGINT", onSignal);
};

try {
  await start();
} catch {
  process.stderr.write("Не удалось запустить BroVibe.\n");
  process.exitCode = 1;
}
