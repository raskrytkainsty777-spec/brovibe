import { z } from "zod";

export const catalogSchema = z.object({
  data: z.array(
    z.object({
      created: z.number().int().nonnegative().optional(),
      id: z
        .string()
        .min(1)
        .max(512)
        .refine((id) => id.isWellFormed() && !id.includes("\u0000")),
      object: z.literal("model").optional(),
    })
  ),
  object: z.literal("list").optional(),
});
