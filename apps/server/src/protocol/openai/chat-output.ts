import { finalUsage, sanitizeUsage } from "../../accounting";
import { invalidUpstreamResponse } from "../../connectors/failure";
import { classifyUpstreamError, containsCredential } from "./errors";
import { chunkSchema, completionSchema } from "./schemas/chat-output";
import { errorEnvelope } from "./schemas/errors";

export const readCompletion = (
  value: unknown,
  secret: string,
  stream: boolean,
  hideUsage = false
) => {
  if (errorEnvelope.safeParse(value).success) {
    throw classifyUpstreamError(502, value);
  }
  const result = (stream ? chunkSchema : completionSchema).safeParse(value);
  if (!result.success) {
    throw invalidUpstreamResponse();
  }
  const { choices, usage, ...metadata } = result.data;
  const sanitizedUsage = sanitizeUsage(usage);
  const isFinal =
    !stream || choices.every(({ finish_reason }) => !!finish_reason);
  const publicUsage = usage === null ? null : sanitizedUsage;
  const body = JSON.stringify(
    {
      ...metadata,
      choices,
      usage: hideUsage ? undefined : publicUsage,
    },
    (_, field: unknown) => {
      if (typeof field === "string" && containsCredential(field, secret)) {
        throw invalidUpstreamResponse();
      }
      return field;
    }
  );
  return {
    body,
    usageOnly: choices.length === 0 && usage !== undefined,
    usage: sanitizedUsage && isFinal ? finalUsage(usage) : undefined,
  };
};
