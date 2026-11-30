import { SQL } from "bun";
import { drizzle } from "drizzle-orm/bun-sql";

export const connectDatabase = (url: string) => {
  const client = new SQL({ url, connectionTimeout: 5, max: 10 });
  return drizzle(client, { logger: false });
};

export type Database = ReturnType<typeof connectDatabase>;
