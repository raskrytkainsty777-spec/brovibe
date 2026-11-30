import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import type { DecryptCredential } from "../db/credentials";
import { settingsSchema } from "./validator";

export const readSetting = async (name: string) => {
  const path = Bun.env[`${name}_FILE`];
  if (path) {
    try {
      const value = await Bun.file(path).text();
      return value.trim();
    } catch {
      throw new Error(`Не удалось прочитать секрет ${name}.`);
    }
  }
  return Bun.env[name];
};

export const readDatabaseUrl = async () => {
  const value = await readSetting("DATABASE_URL");
  const parsed = value ? URL.parse(value) : null;
  if (
    !(
      value &&
      parsed &&
      ["postgresql:", "postgres:"].includes(parsed.protocol) &&
      parsed.hostname
    )
  ) {
    throw new Error(
      "Задайте DATABASE_URL_FILE или DATABASE_URL для PostgreSQL."
    );
  }
  return value;
};

export const loadConfig = async () => {
  const [databaseUrl, passwordHash, encryptionKey, inviteCode] =
    await Promise.all([
      readDatabaseUrl(),
      readSetting("ADMIN_PASSWORD_HASH"),
      readSetting("CREDENTIAL_ENCRYPTION_KEY"),
      readSetting("CUSTOMER_INVITE_CODE"),
    ]);
  const result = settingsSchema.safeParse({
    ...Bun.env,
    ADMIN_PASSWORD_HASH: passwordHash,
    CUSTOMER_INVITE_CODE: inviteCode || undefined,
    CREDENTIAL_ENCRYPTION_KEY: encryptionKey,
  });
  if (!result.success) {
    const fields = result.error.issues
      .map((issue) => issue.path.join("."))
      .join(", ");
    throw new Error(`Отсутствуют или неверно заданы настройки ${fields}.`);
  }
  const values = result.data;
  const key = Buffer.from(values.CREDENTIAL_ENCRYPTION_KEY, "hex");
  const decryptCredential: DecryptCredential = ({
    id,
    ciphertext,
    nonce,
    tag,
  }) => {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(nonce, "base64")
    );
    decipher.setAAD(Buffer.from(id));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([
      decipher.update(ciphertext, "base64"),
      decipher.final(),
    ]).toString("utf-8");
  };
  return {
    adminOrigin: values.ADMIN_ORIGIN,
    adminPasswordHash: values.ADMIN_PASSWORD_HASH,
    adminSessionTtlMs: values.ADMIN_SESSION_TTL_MS,
    adminTrustedProxies: values.ADMIN_TRUSTED_PROXIES,
    adminUsername: values.ADMIN_USERNAME,
    customerInviteCode: values.CUSTOMER_INVITE_CODE,
    databaseUrl,
    decryptCredential,
    encryptCredential(id: string, secret: string) {
      const nonce = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, nonce);
      cipher.setAAD(Buffer.from(id));
      const ciphertext = Buffer.concat([
        cipher.update(secret, "utf-8"),
        cipher.final(),
      ]);
      return {
        ciphertext: ciphertext.toString("base64"),
        nonce: nonce.toString("base64"),
        tag: cipher.getAuthTag().toString("base64"),
      };
    },
    port: values.PORT,
  };
};

export type Config = Awaited<ReturnType<typeof loadConfig>>;
