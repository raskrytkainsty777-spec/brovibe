import { expect, test } from "bun:test";

import type { Database } from "../../db";
import { proxyCompletion } from "../completion";
import type { AcceptedChat } from "../routing";

test("the gateway persists an injected connector's reference before reading its body", async () => {
  const writes: Record<string, unknown>[] = [];
  const db = {
    update: () => ({
      set: (data: Record<string, unknown>) => ({
        where: () => {
          writes.push(data);
        },
      }),
    }),
  } as unknown as Database;
  const accepted = {
    credential: {} as AcceptedChat["credential"],
    customerId: "customer-id",
    id: "local-id",
    provider: {
      kind: "openai",
      accountingMode: "manual",
    } as AcceptedChat["provider"],
    tariff: { markupBps: 0, rateUsd: "1", weight: "1" },
  };
  const response = await proxyCompletion({
    accepted,
    chat: {
      model: "fixture/chat",
      messages: [{ role: "user", content: "Hi" }],
    },
    client: new AbortController().signal,
    config: {
      decryptCredential: () => "fixture",
      connect: () => ({
        listModels: () => Promise.resolve([]),
        openChat: (secret, chat) => {
          expect(secret).toBe("fixture");
          expect(chat.model).toBe("fixture/chat");
          return Promise.resolve({
            requestId: "remote-id",
            status: 200,
            abort() {},
            read() {
              expect(writes).toEqual([
                { upstreamRequestId: "remote-id", upstreamStatus: 200 },
              ]);
              return Promise.resolve({ kind: "json", body: "{}" });
            },
          });
        },
      }),
    },
    db,
  });
  expect(await response.json()).toEqual({});
  expect(response.headers.get("X-Request-Id")).toBe("local-id");
  expect(writes[1]?.deliveryStatus).toBe("completed");
});
