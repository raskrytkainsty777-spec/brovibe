import { sessionQuery } from "@client/api";
import type { Customer } from "@client/api";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { useMemo } from "react";

import { QueryState } from "@/components/feedback";

import { Login } from "./login";
import { Workspace } from "./workspace";

const Account = ({ user }: { user: Customer }) => {
  // Remount the private data cache whenever the authenticated account changes.
  const client = useMemo(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: 10_000 } },
      }),
    []
  );
  return (
    <QueryClientProvider client={client}>
      <Workspace user={user} />
    </QueryClientProvider>
  );
};

export const App = () => {
  const session = useQuery(sessionQuery);
  if (session.isPending || session.error) {
    return (
      <main className="session-check">
        <QueryState query={session} />
      </main>
    );
  }
  return session.data ? (
    <Account key={session.data.id} user={session.data} />
  ) : (
    <Login />
  );
};
