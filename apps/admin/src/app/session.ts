import { queryOptions } from "@tanstack/react-query";

import { api, ApiError } from "@/api";

export interface Operator {
  username: string;
}

export const sessionKey = ["session"];

export const sessionQuery = queryOptions({
  queryKey: sessionKey,
  queryFn: async ({ signal }) => {
    try {
      return await api<Operator>("/session", "GET", undefined, signal);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        return null;
      }
      throw error;
    }
  },
});
