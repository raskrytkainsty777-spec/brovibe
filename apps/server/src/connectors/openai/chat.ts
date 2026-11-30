import { validateWeightedUnits } from "../../accounting";
import { readCompletion } from "../../protocol/openai/chat-output";
import { containsCredential } from "../../protocol/openai/errors";
import type { ChatInput } from "../../protocol/openai/schemas/chat-input";
import { readCompletionEvent, sseEvents } from "../../protocol/openai/sse";
import type {
  ChatDelivery,
  ChatExchange,
  CompletionEvent,
  ConnectorOptions,
} from "../contracts";
import { connectionLost, invalidUpstreamResponse } from "../failure";
import { hasMediaType, UpstreamExchange, upstreamFailure } from "./transport";

const maxJsonResponse = 8 * 1024 * 1024;
const safeId = /^[!-~]{1,256}$/u;

const readStream = async (
  body: ReadableStream<Uint8Array>,
  exchange: UpstreamExchange,
  options: ConnectorOptions,
  secret: string,
  hideUsage: boolean
): Promise<ChatDelivery> => {
  let streaming = false;
  const frames = sseEvents(body, (reader) =>
    streaming
      ? exchange.run(options.idleTimeoutMs, () => reader.read())
      : reader.read()
  );
  const parseEvents = async function* parseEvents(): AsyncGenerator<
    CompletionEvent,
    void
  > {
    for await (const frame of frames) {
      yield readCompletionEvent(frame, secret, hideUsage);
    }
  };
  const events = parseEvents();
  try {
    // Validate the first data event while the gateway can still return an HTTP error.
    const first = await exchange.run(options.headersTimeoutMs, async () => {
      while (true) {
        // oxlint-disable-next-line no-await-in-loop -- Inspect events in arrival order.
        const event = await events.next();
        if (event.done) {
          throw connectionLost();
        }
        if (event.value.kind === "data") {
          return event.value;
        }
        if (event.value.kind === "done") {
          throw invalidUpstreamResponse();
        }
      }
    });
    streaming = true;
    return { kind: "sse", first, events };
  } catch (error) {
    exchange.abort();
    await events.return().catch(() => false);
    throw error;
  }
};

export const openChat = async (
  options: ConnectorOptions,
  secret: string,
  input: ChatInput,
  signal: AbortSignal,
  collectStreamUsage = false
): Promise<ChatExchange> => {
  const exchange = new UpstreamExchange(options, [signal]);
  try {
    const hideUsage =
      collectStreamUsage &&
      input.stream === true &&
      !input.stream_options?.include_usage;
    const body = hideUsage
      ? {
          ...input,
          stream_options: { ...input.stream_options, include_usage: true },
        }
      : input;
    const response = await exchange.open(
      "chat/completions",
      secret,
      JSON.stringify(body),
      input.stream === true
    );
    const id = response.headers.get(options.requestIdHeader);
    const sse = hasMediaType(response, "text/event-stream");
    const json = hasMediaType(response, "application/json");
    const unitsFinal =
      (sse && options.weightedUnitsSseFinal) ||
      (json && options.weightedUnitsJsonFinal);
    return {
      status: response.status,
      requestId:
        id && safeId.test(id) && !containsCredential(id, secret) ? id : null,
      weightedUnits:
        unitsFinal && (response.status < 300 || response.status >= 400)
          ? validateWeightedUnits(
              response.headers.get(options.weightedUnitsHeader)
            )
          : undefined,
      abort: () => exchange.abort(),
      async read() {
        if (!response.ok) {
          throw await upstreamFailure(response, exchange);
        }
        if (input.stream) {
          if (!(sse && response.body)) {
            throw invalidUpstreamResponse();
          }
          return await readStream(
            response.body,
            exchange,
            options,
            secret,
            hideUsage
          );
        }
        if (!json) {
          throw invalidUpstreamResponse();
        }
        const completion = readCompletion(
          await exchange.json(response, maxJsonResponse),
          secret,
          false
        );
        return { kind: "json", ...completion };
      },
    };
  } catch (error) {
    exchange.abort();
    throw error;
  }
};
