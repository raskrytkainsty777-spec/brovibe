import { z } from "zod";

const name = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/u);
const textPart = z.strictObject({
  text: z.string(),
  type: z.literal("text"),
});
const text = z.union([z.string(), z.array(textPart).min(1)]);
const functionCall = z.strictObject({ arguments: z.string(), name });
const toolCall = z.strictObject({
  function: functionCall,
  id: z.string().min(1),
  type: z.literal("function"),
});

const assistantMessage = z
  .strictObject({
    content: text.nullish(),
    function_call: functionCall.optional(),
    name: name.optional(),
    refusal: z.string().nullish(),
    role: z.literal("assistant"),
    tool_calls: z.array(toolCall).min(1).optional(),
  })
  .refine(
    ({ content, function_call, refusal, tool_calls }) =>
      (content !== null && content !== undefined) ||
      function_call !== undefined ||
      (refusal !== null && refusal !== undefined) ||
      tool_calls !== undefined
  );

const messages = z
  .array(
    z.union([
      z.strictObject({
        content: text,
        name: name.optional(),
        role: z.enum(["developer", "system", "user"]),
      }),
      assistantMessage,
      z.strictObject({
        content: text,
        role: z.literal("tool"),
        tool_call_id: z.string().min(1),
      }),
      z.strictObject({
        content: z.string().nullable(),
        name,
        role: z.literal("function"),
      }),
    ])
  )
  .min(1);

const functionDefinition = z.strictObject({
  description: z.string().optional(),
  name,
  parameters: z.record(z.string(), z.unknown()).optional(),
  strict: z.boolean().nullish(),
});
const functionName = z.strictObject({ name });
const selection = z.enum(["auto", "none", "required"]);
const stop = z.union([z.string(), z.array(z.string()).min(1).max(4)]);
const tokenLimit = z.number().int().positive();

export const chatInput = z
  .strictObject({
    frequency_penalty: z.number().min(-2).max(2).nullish(),
    function_call: z.union([z.enum(["auto", "none"]), functionName]).optional(),
    functions: z.array(functionDefinition).min(1).optional(),
    logit_bias: z
      .record(z.string(), z.number().int().min(-100).max(100))
      .nullish(),
    logprobs: z.boolean().nullish(),
    max_completion_tokens: tokenLimit.nullish(),
    max_tokens: tokenLimit.nullish(),
    messages,
    modalities: z.tuple([z.literal("text")]).optional(),
    model: z.string().min(1).max(512),
    n: z.literal(1).nullish(),
    parallel_tool_calls: z.boolean().optional(),
    presence_penalty: z.number().min(-2).max(2).nullish(),
    reasoning_effort: z
      .enum(["none", "minimal", "low", "medium", "high", "xhigh", "max"])
      .nullish(),
    response_format: z
      .union([
        z.strictObject({ type: z.enum(["text", "json_object"]) }),
        z.strictObject({
          json_schema: z.strictObject({
            description: z.string().optional(),
            name,
            schema: z.record(z.string(), z.unknown()),
            strict: z.boolean().nullish(),
          }),
          type: z.literal("json_schema"),
        }),
      ])
      .optional(),
    seed: z.number().int().nullish(),
    stop: stop.nullish(),
    stream: z.boolean().nullish(),
    stream_options: z
      .strictObject({
        include_obfuscation: z.boolean().optional(),
        include_usage: z.boolean().optional(),
      })
      .nullish(),
    temperature: z.number().min(0).max(2).nullish(),
    tool_choice: z
      .union([
        selection,
        z.strictObject({ function: functionName, type: z.literal("function") }),
      ])
      .optional(),
    tools: z
      .array(
        z.strictObject({
          function: functionDefinition,
          type: z.literal("function"),
        })
      )
      .min(1)
      .optional(),
    top_logprobs: z.number().int().min(0).max(20).nullish(),
    top_p: z.number().min(0).max(1).nullish(),
    user: z.string().max(256).optional(),
  })
  .refine(
    ({ stream, stream_options }) =>
      stream === true || stream_options === null || stream_options === undefined
  );

export type ChatInput = z.infer<typeof chatInput>;
