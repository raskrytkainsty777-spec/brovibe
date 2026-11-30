import { z } from "zod";

import { firstQueryValues, pagination } from "../../journal/validator";

export const usagePageSchema = z.preprocess(
  firstQueryValues,
  pagination
    .extend({
      requestId: z.uuid().optional(),
      chargesOnly: z.literal("true").optional(),
    })
    .strict()
);
