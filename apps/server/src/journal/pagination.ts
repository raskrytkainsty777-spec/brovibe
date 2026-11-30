import { sql } from "drizzle-orm";

import { requests } from "../schema";

// Preserve PostgreSQL microseconds across pages with the same JavaScript timestamp.
export const cursorTime = sql<string>`to_char(${requests.startedAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

export const beforeCursor = (cursor: [string, string] | undefined) =>
  cursor
    ? sql`(${requests.startedAt}, ${requests.id}) < (${cursor[0]}::timestamptz, ${cursor[1]}::uuid)`
    : undefined;

export const requestPage = <T extends { cursorTime: string; id: string }>(
  rows: T[],
  limit: number
) => {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  const nextCursor =
    rows.length > limit && last
      ? Buffer.from(JSON.stringify([last.cursorTime, last.id])).toString(
          "base64url"
        )
      : null;
  return { items, nextCursor };
};
