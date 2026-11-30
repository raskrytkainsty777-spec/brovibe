import { z } from "zod";

export const tokenCountSchema = z.number().int().nonnegative();

export const usageSchema = z.object({
  completion_tokens: tokenCountSchema.optional(),
  completion_tokens_details: z
    .object({
      accepted_prediction_tokens: tokenCountSchema.optional(),
      audio_tokens: tokenCountSchema.optional(),
      reasoning_tokens: tokenCountSchema.optional(),
      rejected_prediction_tokens: tokenCountSchema.optional(),
    })
    .optional(),
  prompt_tokens: tokenCountSchema.optional(),
  prompt_tokens_details: z
    .object({
      audio_tokens: tokenCountSchema.optional(),
      cached_tokens: tokenCountSchema.optional(),
    })
    .optional(),
  total_tokens: tokenCountSchema.optional(),
});
