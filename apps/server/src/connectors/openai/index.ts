import type { Connector, ConnectorOptions } from "../contracts";
import { normalizeUpstreamBaseUrl } from "./base-url";
import { fetchCatalog } from "./catalog";
import { openChat } from "./chat";

export const createOpenAiConnector = (options: ConnectorOptions): Connector => {
  const configured = {
    ...options,
    baseUrl: normalizeUpstreamBaseUrl(options.baseUrl),
  };
  return {
    listModels: (secret, signal) => fetchCatalog(configured, secret, signal),
    openChat: (secret, input, signal, collectStreamUsage) =>
      openChat(configured, secret, input, signal, collectStreamUsage),
  };
};
