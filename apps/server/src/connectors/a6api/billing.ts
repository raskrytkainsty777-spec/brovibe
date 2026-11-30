import { Money } from "../../accounting";
import type { BillingRead, SettledCharge } from "../contracts";
import { readJson } from "../http-json";
import { a6RetryAt, readA6Charges } from "./receipts";
import { billingStatusSchema } from "./validator";

const rateLimit = async (response: Response) => {
  const retryAt = a6RetryAt(response.headers.get("Retry-After"), Date.now());
  await response.body?.cancel();
  return { kind: "retry" as const, retryAt };
};

const readBillingJson = async (response: Response) => {
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`A6API billing lookup returned HTTP ${response.status}`);
  }
  return readJson(response.body, 4 * 1024 * 1024);
};

export const readA6Billing = async (
  baseUrl: string,
  secret: string,
  abort: AbortSignal
): Promise<BillingRead> => {
  const signal = AbortSignal.any([abort, AbortSignal.timeout(8000)]);
  const read = (path: string, headers?: HeadersInit) =>
    fetch(new URL(path, baseUrl), { headers, redirect: "error", signal });

  // shortcut: The token endpoint exposes recent entries; use historical exports if gaps appear.
  const response = await read("/api/log/token", {
    authorization: `Bearer ${secret}`,
  });
  if (response.status === 429) {
    return rateLimit(response);
  }

  const receipts = readA6Charges(await readBillingJson(response));
  const charges = new Map<string, SettledCharge>();
  if (receipts.size === 0 || abort.aborted) {
    return { kind: "charges", charges };
  }
  const statusResponse = await read("/api/status");
  if (statusResponse.status === 429) {
    return rateLimit(statusResponse);
  }
  const status = await readBillingJson(statusResponse);
  const units = billingStatusSchema.parse(status).data.quota_per_unit;
  for (const [id, receipt] of receipts) {
    if (receipt) {
      charges.set(id, {
        modelId: receipt.model_name,
        purchaseUsd: new Money(receipt.quota).div(units).toString(),
      });
    }
  }
  return { kind: "charges", charges };
};
