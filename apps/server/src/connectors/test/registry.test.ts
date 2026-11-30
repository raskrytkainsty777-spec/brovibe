import { expect, spyOn, test } from "bun:test";

import { createConnector } from "..";
import type { ConnectorOptions } from "../contracts";

const options: ConnectorOptions = {
  baseUrl: "https://provider.example/sandbox",
  headersTimeoutMs: 1000,
  idleTimeoutMs: 1000,
  requestIdHeader: "x-request-id",
  weightedUnitsHeader: "x-weighted-units",
  weightedUnitsJsonFinal: false,
  weightedUnitsSseFinal: false,
};

test("only the A6API connector handles provider billing, using normalised charges", async () => {
  const provider = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json({
        success: true,
        data: [
          {
            request_id: "charge-id",
            model_name: "fixture/chat",
            quota: Number.MAX_SAFE_INTEGER,
            type: 2,
            other:
              '{"billing_source":"wallet","settle_phase":"request_settled"}',
          },
        ],
      })
    )
    .mockResolvedValueOnce(
      Response.json({
        success: true,
        data: { quota_per_unit: 4096, quota_display_type: "USD" },
      })
    );
  try {
    expect(createConnector("openai", options).readBilling).toBeUndefined();
    const a6api = createConnector("a6api", options);
    expect(
      await a6api.readBilling?.("fixture", new AbortController().signal)
    ).toEqual({
      kind: "charges",
      charges: new Map([
        [
          "charge-id",
          {
            modelId: "fixture/chat",
            purchaseUsd: "2199023255551.999755859375",
          },
        ],
      ]),
    });
    expect(provider.mock.calls.map(([url]) => String(url))).toEqual([
      "https://provider.example/api/log/token",
      "https://provider.example/api/status",
    ]);
    expect(
      new Headers(provider.mock.calls[0]?.[1]?.headers).get("authorization")
    ).toBe("Bearer fixture");
  } finally {
    provider.mockRestore();
  }
});
