import { createHash, randomBytes } from "node:crypto";

import type { Database } from "../db";
import { clientKeys } from "../schema";

export const keyColumns = {
  id: clientKeys.id,
  name: clientKeys.name,
  prefix: clientKeys.prefix,
  createdAt: clientKeys.createdAt,
  revokedAt: clientKeys.revokedAt,
};

export const issueClientKey = async (
  db: Database,
  owner: { name: string; ownerLabel: string; customerId?: string }
) => {
  const secret = `brovibe_${randomBytes(32).toString("base64url")}`;
  const [key] = await db
    .insert(clientKeys)
    .values({
      ...owner,
      prefix: secret.slice(0, 16),
      secretHash: createHash("sha256").update(secret).digest("hex"),
    })
    .returning(keyColumns);
  if (!key) {
    throw new Error("Не удалось выпустить ключ.");
  }
  return { ...key, secret };
};
