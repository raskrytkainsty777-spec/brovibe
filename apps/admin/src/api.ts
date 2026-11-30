export interface ClientKey {
  id: string;
  name: string;
  ownerLabel: string;
  prefix: string;
  createdAt: string;
  revokedAt: string | null;
}

export interface UpstreamKey {
  id: string;
  connectorId: string | null;
  name: string;
  mask: string;
  state: "draft" | "tested" | "active" | "disabled";
  testResult: string | null;
  testedAt: string | null;
  catalog: string[];
  createdAt: string;
}

export interface ProviderConnector {
  id: string;
  version: number;
  name: string;
  kind: string;
  baseUrl: string;
  accountingMode: "weighted" | "manual" | "provider";
  requestIdHeader: string;
  weightedUnitsHeader: string;
  weightedUnitsJsonFinal: boolean;
  weightedUnitsSseFinal: boolean;
  headersTimeoutMs: number;
  idleTimeoutMs: number;
}

export interface ConnectorKind {
  id: string;
  label: string;
  supportsBilling: boolean;
}

export interface ConnectorInventory {
  items: ProviderConnector[];
  kinds: ConnectorKind[];
}

export interface Tariff {
  id: string;
  modelId: string;
  version: number;
  rate: string;
  weight: string;
  markupBps: number;
  evidence: string;
  createdAt: string;
}

export interface Model {
  id: string;
  externalId: string;
  name: string;
  approved: boolean;
  enabled: boolean;
  updatedAt: string;
  tariff: Tariff | null;
}

export type Delivery =
  | "in_progress"
  | "completed"
  | "failed"
  | "cancelled"
  | "interrupted";
export type Accounting = "pending" | "known" | "needs_review";
export type Source = "reported" | "calculated" | "manual" | "unknown";

export interface Amounts {
  cost: string | null;
  price: string | null;
  markup: string | null;
}

export interface Operation extends Amounts {
  id: string;
  clientKeyId: string;
  clientKeyName: string;
  clientOwnerLabel: string;
  clientKeyPrefix: string;
  upstreamCredentialId: string;
  upstreamKeyName: string;
  upstreamKeyMask: string;
  modelId: string;
  externalModelId: string;
  modelName: string;
  tariffVersionId: string;
  tariffVersion: number;
  tariffEvidence: string;
  rate: string;
  weight: string;
  markupBps: number;
  mode: "json" | "sse";
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
  deliveryStatus: Delivery;
  clientStatus: number | null;
  upstreamStatus: number | null;
  failureReason: string | null;
  upstreamRequestId: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  weightedUnits: string | null;
  accountingStatus: Accounting;
  source: Source;
  version: number;
  resolutionEvidence: string | null;
  resolutionReference: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  previousCost: string | null;
}

export interface Summary {
  count: number;
  needsReview: number;
  sources: Record<Source, number>;
  known: Amounts;
  calculated: Amounts;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export const api = async <T>(
  path: string,
  method = "GET",
  body?: object,
  signal?: AbortSignal
): Promise<T> => {
  const response = await fetch(`/admin/api${path}`, {
    method,
    signal,
    ...(body && {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    }),
  });
  if (!response.ok) {
    const payload: { error?: { message?: string } } | null = await response
      .json()
      .catch(() => null);
    throw new ApiError(
      payload?.error?.message ?? "Запрос не выполнен. Повторите попытку.",
      response.status
    );
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
};

export const clientKeysQuery = {
  queryKey: ["client-keys"],
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    api<ClientKey[]>("/client-keys", "GET", undefined, signal),
};

export const upstreamKeysQuery = {
  queryKey: ["upstream-keys"],
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    api<UpstreamKey[]>("/upstream-keys", "GET", undefined, signal),
};

export const modelsQuery = {
  queryKey: ["models"],
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    api<Model[]>("/models", "GET", undefined, signal),
};

export const connectorsQuery = {
  queryKey: ["connectors"],
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    api<ConnectorInventory>("/connectors", "GET", undefined, signal),
};
