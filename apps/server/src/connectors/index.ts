import { createA6ApiConnector } from "./a6api";
import type { ConnectorOptions } from "./contracts";
import { createOpenAiConnector } from "./openai";

const connectors = {
  openai: {
    label: "OpenAI-совместимый API",
    supportsBilling: false,
    create: createOpenAiConnector,
  },
  a6api: {
    label: "A6API",
    supportsBilling: true,
    create: createA6ApiConnector,
  },
};
export type ConnectorName = keyof typeof connectors;

export const connectorNames = Object.keys(connectors) as ConnectorName[];

export const connectorKinds = connectorNames.map((id) => {
  const { label, supportsBilling } = connectors[id];
  return { id, label, supportsBilling };
});

export const createConnector = (
  name: ConnectorName,
  options: ConnectorOptions
) => connectors[name].create(options);
