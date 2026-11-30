import {
  infiniteQueryOptions,
  QueryClient,
  queryOptions,
} from "@tanstack/react-query";

export interface Customer {
  email: string;
  id: string;
}

export interface Key {
  createdAt: string;
  id: string;
  name: string;
  prefix: string;
  revokedAt: string | null;
}

interface Model {
  id: string;
  name: string;
  pricePerMillionTokensUsd: string | null;
}

export interface UsageDay {
  date: string;
  inputTokens: string;
  outputTokens: string;
  requestCount: number;
  spendUsd: string;
  unpricedCount: number;
}

interface Usage {
  balanceUsd: string;
  daily: UsageDay[];
  inputTokens: string;
  spendUsd: string;
  unpricedCount: number;
  outputTokens: string;
  requestCount: number;
}

export interface RequestRow {
  deliveryStatus:
    | "cancelled"
    | "completed"
    | "failed"
    | "in_progress"
    | "interrupted";
  id: string;
  inputTokens: number | null;
  keyName: string;
  model: string;
  outputTokens: number | null;
  priceUsd: string | null;
  startedAt: string;
}

interface RequestsPage {
  items: RequestRow[];
  nextCursor: string | null;
}

export const sessionClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

export const sessionKey = ["session"];

export const api = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(`/cabinet/api${path}`, {
    ...init,
    ...(init?.body && { headers: { "Content-Type": "application/json" } }),
  });
  if (!response.ok) {
    if (response.status === 401 && path !== "/signup") {
      sessionClient.setQueryData(sessionKey, null);
    }
    const problem: { error?: { message?: string } } | null = await response
      .json()
      .catch(() => null);
    throw new Error(
      problem?.error?.message ?? "Запрос не выполнен. Попробуйте ещё раз."
    );
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
};

export const sessionQuery = queryOptions<Customer | null>({
  queryKey: sessionKey,
  refetchInterval: (query) => (query.state.data ? 30_000 : false),
  queryFn: async ({ signal }) => {
    const response = await fetch("/cabinet/api/session", { signal });
    if (response.status === 401) {
      return null;
    }
    if (!response.ok) {
      throw new Error("Не удалось проверить сессию.");
    }
    return (await response.json()) as Customer;
  },
});

export const keysQuery = queryOptions({
  queryKey: ["keys"],
  queryFn: ({ signal }) => api<Key[]>("/keys", { signal }),
});

export const modelsQuery = queryOptions({
  queryKey: ["models"],
  queryFn: ({ signal }) => api<Model[]>("/models", { signal }),
});

export const usageQuery = queryOptions({
  queryKey: ["usage"],
  refetchInterval: 10_000,
  queryFn: ({ signal }) => api<Usage>("/usage", { signal }),
});

export const requestsQuery = (requestId = "", chargesOnly = false) =>
  infiniteQueryOptions({
    queryKey: ["requests", requestId, chargesOnly],
    refetchInterval: 10_000,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: "30" });
      if (requestId) {
        params.set("requestId", requestId);
      }
      if (chargesOnly) {
        params.set("chargesOnly", "true");
      }
      if (pageParam) {
        params.set("cursor", pageParam);
      }
      return api<RequestsPage>(`/requests?${params}`, { signal });
    },
    getNextPageParam: (page) => page.nextCursor,
  });
