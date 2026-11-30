import { z } from "zod";

export const utcTimestamp = z.iso
  .datetime()
  .refine(
    (value) =>
      !value.startsWith("0000-") && (value.split(".")[1]?.length ?? 0) <= 7
  );
export const pagination = z.object({
  limit: z
    .string()
    .regex(/^\d{1,3}$/u)
    .transform(Number)
    .pipe(z.int().min(1).max(100))
    .default(30),
  cursor: z
    .string()
    .max(256)
    .regex(/^[A-Za-z0-9_-]+$/u)
    .transform((value, ctx): unknown => {
      try {
        return JSON.parse(Buffer.from(value, "base64url").toString());
      } catch {
        ctx.addIssue({ code: "custom", message: "Неверный курсор." });
        return z.NEVER;
      }
    })
    .pipe(z.tuple([utcTimestamp, z.uuid()]))
    .optional(),
});
export const firstQueryValues = (raw: unknown) => {
  if (typeof raw !== "object" || raw === null) {
    return raw;
  }
  // Match the first-value semantics of Hono's single-value query accessor.
  return Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [
      key,
      Array.isArray(value) ? value[0] : value,
    ])
  );
};
