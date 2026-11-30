import type { Connector, ConnectorOptions } from "../contracts";
import { createOpenAiConnector } from "../openai";
import { readA6Billing } from "./billing";

export const createA6ApiConnector = (options: ConnectorOptions): Connector => ({
  ...createOpenAiConnector(options),
  readBilling: (secret, signal) =>
    readA6Billing(options.baseUrl, secret, signal),
});
