import { z } from "zod";

const origin = z.string().transform((value, ctx) => {
  const url = URL.parse(value);
  if (
    url &&
    (url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) &&
    value === url.origin
  ) {
    return url.origin;
  }
  ctx.addIssue({
    code: "custom",
    message: "Укажите origin без пути. HTTP разрешён на loopback.",
  });
  return z.NEVER;
});

const positiveInt = z.coerce.number().int().min(1);
const proxyAddress = z.union([z.ipv4(), z.ipv6(), z.cidrv4(), z.cidrv6()]);
export const settingsSchema = z.object({
  ADMIN_ORIGIN: origin,
  ADMIN_TRUSTED_PROXIES: z
    .string()
    .default("")
    .transform((value) =>
      value
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean)
    )
    .pipe(z.array(proxyAddress)),
  ADMIN_USERNAME: z.string().trim().min(1).max(120),
  ADMIN_PASSWORD_HASH: z.string().regex(/^\$(?:argon2id|2[aby])\$/u),
  ADMIN_SESSION_TTL_MS: positiveInt.max(604_800_000).default(43_200_000),
  CUSTOMER_INVITE_CODE: z.string().min(16).max(256).optional(),
  CREDENTIAL_ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/iu),
  PORT: positiveInt.max(65_535).default(3000),
});
