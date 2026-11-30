import { migrate } from "drizzle-orm/bun-sql/migrator";

import { readDatabaseUrl } from "./config";
import { connectDatabase } from "./db";

const run = async () => {
  const db = connectDatabase(await readDatabaseUrl());
  try {
    await migrate(db, { migrationsFolder: `${import.meta.dir}/../drizzle` });
  } finally {
    await db.$client.close();
  }
};

try {
  await run();
  process.stdout.write("Миграции PostgreSQL применены.\n");
} catch {
  process.stderr.write(
    "Не удалось применить миграции PostgreSQL. Проверьте подключение и версию схемы.\n"
  );
  process.exitCode = 1;
}
