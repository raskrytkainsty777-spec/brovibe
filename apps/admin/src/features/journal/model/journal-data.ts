import type { QueryClient } from "@tanstack/react-query";

import type { Operation } from "@/api";

export type JournalFilters = Record<string, string>;

export interface JournalPage {
  items: Operation[];
  nextCursor: string | null;
}

export const journalRefreshMs = 8000;

export const refreshJournal = (queryClient: QueryClient) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: ["requests"] }),
    queryClient.invalidateQueries({ queryKey: ["summary"] }),
  ]);
