import type { UsageEvidence } from "../accounting";
import type { ChatDelivery } from "../connectors/contracts";
import { connectionLost } from "../connectors/failure";
import type { Delivery, Finish } from "./completion";
import { errorBody, requestOutcome, transportError } from "./errors";

const eventEncoder = new TextEncoder();

interface StreamOptions {
  delivery: Extract<ChatDelivery, { kind: "sse" }>;
  abortUpstream: () => void;
  client: AbortSignal;
  finish: Finish;
  id: string;
  recordUsage: (usage: UsageEvidence) => void;
  shutdown?: AbortSignal;
}

export const relayCompletion = ({
  delivery: { first, events },
  abortUpstream,
  client,
  finish,
  id,
  recordUsage,
  shutdown,
}: StreamOptions) => {
  if (first.usage) {
    recordUsage(first.usage);
  }

  let closed = false;
  const signal = shutdown ? AbortSignal.any([client, shutdown]) : client;
  let onAbort: () => void;
  const close = async (delivery: Delivery, reason?: string) => {
    closed = true;
    signal.removeEventListener("abort", onAbort);
    abortUpstream();
    const result = finish(delivery, 200, reason);
    await events.return().catch(() => false);
    await result;
  };

  const relay = new ReadableStream<Uint8Array>({
    async cancel() {
      if (!closed) {
        await close(
          shutdown?.aborted ? "interrupted" : "cancelled",
          shutdown?.aborted ? "server_shutdown" : "client_cancelled"
        );
      }
    },
    async pull(controller) {
      try {
        while (true) {
          if (closed) {
            return;
          }
          // oxlint-disable-next-line no-await-in-loop -- Read only when the consumer needs the next event.
          const next = await events.next();
          if (closed) {
            return;
          }
          if (next.done) {
            throw connectionLost();
          }
          const event = next.value;
          if (event.kind === "data" && event.usage) {
            recordUsage(event.usage);
          }
          if (event.kind === "done") {
            // oxlint-disable-next-line no-await-in-loop -- Store the outcome before forwarding the terminal event.
            await close("completed");
          }
          if (event.bytes) {
            controller.enqueue(event.bytes);
            if (event.kind === "done") {
              controller.close();
            }
            return;
          }
        }
      } catch (error_) {
        if (closed) {
          controller.error(error_);
        } else {
          const { delivery, error } = requestOutcome(
            transportError(error_),
            client,
            shutdown,
            true
          );
          await close(delivery, error.code);
          controller.enqueue(
            eventEncoder.encode(`data: ${JSON.stringify(errorBody(error))}\n\n`)
          );
          controller.close();
        }
      }
    },
    start(controller) {
      if (first.bytes) {
        controller.enqueue(first.bytes);
      }
      onAbort = () => {
        const { delivery, error } = requestOutcome(
          connectionLost(),
          client,
          shutdown,
          true
        );
        close(delivery, error.code).catch(() => false);
        controller.error(error);
      };
      if (signal.aborted) {
        onAbort();
      } else {
        signal.addEventListener("abort", onAbort, { once: true });
      }
    },
  });

  return new Response(relay, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/event-stream; charset=utf-8",
      "X-Request-Id": id,
    },
  });
};
