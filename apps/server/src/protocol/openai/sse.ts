import { invalidUpstreamResponse } from "../../connectors/failure";
import { readCompletion } from "./chat-output";
import { classifyUpstreamError } from "./errors";

type ByteReader = ReadableStreamDefaultReader<Uint8Array>;
type Read = (reader: ByteReader) => ReturnType<ByteReader["read"]>;

const maxEventSize = 256 * 1024;
const newline = 10;
const carriageReturn = 13;
const eventEncoder = new TextEncoder();

export const sseEvents = async function* sseEvents(
  body: ReadableStream<Uint8Array>,
  read: Read = (reader) => reader.read()
) {
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  // Most deltas are small. Grow only when an event needs the space.
  let buffer = new Uint8Array(1024);
  let size = 0;
  let lineLength = 0;
  let skipNewline = false;
  let ended = false;
  try {
    while (true) {
      // oxlint-disable-next-line no-await-in-loop -- The next read follows the current SSE event boundary.
      const next = await read(reader);
      if (next.done) {
        ended = true;
        return;
      }
      for (const byte of next.value) {
        if (skipNewline && byte === newline) {
          skipNewline = false;
          continue;
        }
        skipNewline = byte === carriageReturn;
        const lineEnd = byte === newline || skipNewline;
        if (lineEnd && lineLength === 0) {
          if (size > 0) {
            yield decoder.decode(buffer.subarray(0, size));
          }
          size = 0;
          continue;
        }
        if (size === maxEventSize) {
          throw invalidUpstreamResponse();
        }
        if (size === buffer.length) {
          const larger = new Uint8Array(buffer.length * 2);
          larger.set(buffer);
          buffer = larger;
        }
        buffer[size] = lineEnd ? newline : byte;
        lineLength = lineEnd ? 0 : lineLength + 1;
        size += 1;
      }
    }
  } finally {
    if (!ended) {
      reader.cancel().catch(() => false);
    }
    reader.releaseLock();
  }
};

export const readCompletionEvent = (
  frame: string,
  secret: string,
  hideUsage = false
) => {
  let eventType = "";
  let comment = false;
  const data: string[] = [];
  for (const line of frame.split("\n")) {
    if (line.startsWith(":")) {
      comment = true;
      continue;
    }
    const colon = line.indexOf(":");
    const name = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) {
      value = value.slice(1);
    }
    if (name === "data") {
      data.push(value);
    } else if (name === "event") {
      eventType = value;
    }
  }
  if (data.length === 0) {
    return {
      bytes: comment ? eventEncoder.encode(": keepalive\n\n") : undefined,
      kind: "heartbeat" as const,
    };
  }
  const content = data.join("\n");
  if (eventType === "error") {
    let error: unknown;
    try {
      error = JSON.parse(content);
    } catch {
      throw invalidUpstreamResponse();
    }
    throw classifyUpstreamError(502, error);
  }
  if (content.trim() === "[DONE]") {
    return {
      bytes: eventEncoder.encode("data: [DONE]\n\n"),
      kind: "done" as const,
    };
  }
  const value: unknown = JSON.parse(content);
  const { body, usage, usageOnly } = readCompletion(
    value,
    secret,
    true,
    hideUsage
  );
  return {
    bytes:
      hideUsage && usageOnly
        ? undefined
        : eventEncoder.encode(`data: ${body}\n\n`),
    kind: "data" as const,
    usage,
  };
};
