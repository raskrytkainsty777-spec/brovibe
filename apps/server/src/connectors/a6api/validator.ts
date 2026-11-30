import { z } from "zod";

export const billingStatusSchema = z.object({
  success: z.literal(true),
  data: z.object({
    quota_per_unit: z.int().positive(),
    quota_display_type: z.literal("USD"),
  }),
});

export const logResponseSchema = z.object({
  success: z.literal(true),
  data: z.array(z.unknown()),
});
export const chargeSchema = z.object({
  model_name: z.string().min(1).max(512),
  other: z.string(),
  quota: z.int().nonnegative(),
  request_id: z.string().min(1).max(256),
  type: z.literal(2),
});
export const settlementSchema = z.object({
  billing_source: z.literal("wallet"),
  settle_phase: z.literal("request_settled"),
});

export type Charge = z.infer<typeof chargeSchema>;
