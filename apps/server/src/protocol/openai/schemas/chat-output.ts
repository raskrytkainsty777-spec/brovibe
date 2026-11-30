import { z } from "zod";

const functionCall = z.object({
  arguments: z.string().optional(),
  name: z.string().optional(),
});
const toolCall = z.object({
  function: functionCall.optional(),
  id: z.string().optional(),
  index: z.number().int().nonnegative().optional(),
  type: z.literal("function").optional(),
});

const message = z.object({
  content: z.string().nullish(),
  function_call: functionCall.nullish(),
  refusal: z.string().nullish(),
  role: z.literal("assistant").optional(),
  tool_calls: z.array(toolCall).nullish(),
});

const logprob = z.object({
  bytes: z.array(z.number().int().min(0).max(255)).nullable(),
  logprob: z.number(),
  token: z.string(),
});
const logprobs = z
  .object({
    content: z
      .array(logprob.extend({ top_logprobs: z.array(logprob) }))
      .nullish(),
    refusal: z
      .array(logprob.extend({ top_logprobs: z.array(logprob) }))
      .nullish(),
  })
  .nullish();

const choice = z.object({
  finish_reason: z.string().nullish(),
  index: z.number().int().nonnegative(),
  logprobs,
});

export const completionSchema = z.object({
  choices: z.array(choice.extend({ message })),
  created: z.number().int().nonnegative().optional(),
  id: z.string().optional(),
  model: z.string().optional(),
  object: z.string().optional(),
  service_tier: z.string().nullish(),
  system_fingerprint: z.string().nullish(),
  usage: z.unknown().optional(),
});

export const chunkSchema = completionSchema.extend({
  choices: z.array(choice.extend({ delta: message })),
  obfuscation: z.string().optional(),
});
