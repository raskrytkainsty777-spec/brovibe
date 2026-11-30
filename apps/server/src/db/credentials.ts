import { eq, getTableColumns } from "drizzle-orm";

import type { Database } from "../db";
import { providerConnectors, upstreamCredentials } from "../schema";

export type UpstreamCredential = typeof upstreamCredentials.$inferSelect;

export const encryptedCredentialColumns = {
  id: upstreamCredentials.id,
  ciphertext: upstreamCredentials.ciphertext,
  nonce: upstreamCredentials.nonce,
  tag: upstreamCredentials.tag,
};

export type EncryptedCredential = Pick<
  UpstreamCredential,
  keyof typeof encryptedCredentialColumns
>;
export type DecryptCredential = (credential: EncryptedCredential) => string;

export const findActiveCredential = async (db: Database) => {
  const [credential] = await db
    .select({
      credential: {
        ...encryptedCredentialColumns,
        testedAt: upstreamCredentials.testedAt,
      },
      provider: getTableColumns(providerConnectors),
    })
    .from(upstreamCredentials)
    .innerJoin(
      providerConnectors,
      eq(upstreamCredentials.connectorId, providerConnectors.id)
    )
    .where(eq(upstreamCredentials.state, "active"))
    .limit(1);
  return credential;
};
