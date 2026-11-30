import type { UsageEvidence } from "../accounting";
import type { ChatInput } from "../protocol/openai/schemas/chat-input";

export interface ConnectorOptions {
  baseUrl: string;
  headersTimeoutMs: number;
  idleTimeoutMs: number;
  requestIdHeader: string;
  weightedUnitsHeader: string;
  weightedUnitsJsonFinal: boolean;
  weightedUnitsSseFinal: boolean;
}

export interface CatalogModel {
  id: string;
  created: number;
  object: "model";
  owned_by: string;
}

export type CompletionEvent =
  | { kind: "data"; bytes?: Uint8Array; usage?: UsageEvidence }
  | { kind: "heartbeat"; bytes?: Uint8Array }
  | { kind: "done"; bytes: Uint8Array };

export type ChatDelivery =
  | { kind: "json"; body: string; usage?: UsageEvidence }
  | {
      kind: "sse";
      first: Extract<CompletionEvent, { kind: "data" }>;
      events: AsyncGenerator<CompletionEvent, void>;
    };

export interface ChatExchange {
  status: number;
  requestId: string | null;
  weightedUnits?: string;
  read: () => Promise<ChatDelivery>;
  abort: () => void;
}

export interface SettledCharge {
  modelId: string;
  purchaseUsd: string;
}

export type BillingRead =
  | { kind: "charges"; charges: ReadonlyMap<string, SettledCharge> }
  | { kind: "retry"; retryAt: number };

export interface Connector {
  listModels: (secret: string, signal: AbortSignal) => Promise<CatalogModel[]>;
  openChat: (
    secret: string,
    input: ChatInput,
    signal: AbortSignal,
    collectStreamUsage?: boolean
  ) => Promise<ChatExchange>;
  readBilling?: (secret: string, signal: AbortSignal) => Promise<BillingRead>;
}
