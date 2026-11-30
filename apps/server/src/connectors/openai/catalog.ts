import { containsCredential } from "../../protocol/openai/errors";
import { catalogSchema } from "../../protocol/openai/schemas/catalog";
import type { ConnectorOptions } from "../contracts";
import {
  invalidUpstreamResponse,
  unavailableUpstream,
  UpstreamFailure,
} from "../failure";
import { hasMediaType, UpstreamExchange, upstreamFailure } from "./transport";

export const fetchCatalog = async (
  config: ConnectorOptions,
  secret: string,
  signal?: AbortSignal
) => {
  const exchange = new UpstreamExchange(config, signal ? [signal] : []);
  try {
    const response = await exchange.open("models", secret);
    if (!response.ok) {
      throw await upstreamFailure(response, exchange);
    }
    if (!hasMediaType(response, "application/json")) {
      throw invalidUpstreamResponse();
    }
    const parsed = catalogSchema.safeParse(
      await exchange.json(response, 4 * 1024 * 1024)
    );
    if (
      !parsed.success ||
      parsed.data.data.some(({ id }) => containsCredential(id, secret))
    ) {
      throw invalidUpstreamResponse();
    }
    return [
      ...new Map(
        parsed.data.data.map(({ id, created }) => [
          id,
          {
            created: created ?? 0,
            id,
            object: "model" as const,
            owned_by: "brovibe",
          },
        ])
      ).values(),
    ];
  } catch (error) {
    if (error instanceof UpstreamFailure) {
      throw error;
    }
    if (error instanceof SyntaxError || error instanceof RangeError) {
      throw invalidUpstreamResponse();
    }
    throw unavailableUpstream();
  } finally {
    exchange.abort();
  }
};
