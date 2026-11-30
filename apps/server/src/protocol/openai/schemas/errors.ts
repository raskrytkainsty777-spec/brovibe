import { z } from "zod";

export const errorSchema = z.object({
  error: z.object({
    code: z.string().max(100).nullish(),
    type: z.string().max(100).nullish(),
  }),
});

export const errorEnvelope = z.object({ error: z.object({}) });
