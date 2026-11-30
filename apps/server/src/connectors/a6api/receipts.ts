import { chargeSchema, logResponseSchema, settlementSchema } from "./validator";
import type { Charge } from "./validator";

export const readA6Charges = (payload: unknown) => {
  const charges = new Map<string, Charge | null>();
  for (const value of logResponseSchema.parse(payload).data) {
    const row = chargeSchema.safeParse(value).data;
    if (!row) {
      continue;
    }
    try {
      if (settlementSchema.safeParse(JSON.parse(row.other)).success) {
        charges.set(row.request_id, charges.has(row.request_id) ? null : row);
      }
    } catch {
      continue;
    }
  }
  return charges;
};

export const a6RetryAt = (value: string | null, now: number) => {
  if (value && /^\d+$/u.test(value)) {
    const retryAt = now + Number(value) * 1000;
    if (
      Number.isSafeInteger(retryAt) &&
      Number.isFinite(new Date(retryAt).valueOf())
    ) {
      return retryAt;
    }
  }
  const retryAt = value ? Date.parse(value) : Number.NaN;
  return retryAt > now ? retryAt : now + 60_000;
};
