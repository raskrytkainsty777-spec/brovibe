import { z } from "zod";

import { labelSchema, moneySchema, evidenceSchema } from "../shared/validator";

const externalId = z.string().min(1).max(512);
export const createModelSchema = z.object({ externalId, name: labelSchema });
export const updateModelSchema = z.object({
  name: labelSchema,
  approved: z.boolean(),
  enabled: z.boolean(),
});
export const createTariffSchema = z.object({
  version: z.int().min(0).max(2_147_483_646),
  rate: moneySchema,
  weight: moneySchema.refine((value) => Number(value) > 0),
  markupBps: z.int().min(0).max(2_147_483_647),
  evidence: evidenceSchema,
});
