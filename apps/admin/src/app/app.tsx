import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { QueryState } from "@/components/feedback";

import { useAppearance } from "./appearance";
import { Login } from "./login";
import { sessionQuery } from "./session";
import { Workspace } from "./workspace";

export const App = () => {
  const appearance = useAppearance();
  const previousAuth = useRef<boolean | undefined>(undefined);
  const session = useQuery(sessionQuery);
  const signedIn = !!session.data;
  const sessionReady = !session.isPending && !session.error;
  useEffect(() => {
    if (!sessionReady) {
      return;
    }
    if (
      previousAuth.current !== undefined &&
      previousAuth.current !== signedIn
    ) {
      document.querySelector<HTMLElement>("#root main h1")?.focus();
    }
    previousAuth.current = signedIn;
  }, [sessionReady, signedIn]);

  if (session.isPending || session.error) {
    return (
      <main className="session-state">
        <QueryState query={session} />
      </main>
    );
  }
  return session.data ? (
    <Workspace user={session.data} {...appearance} />
  ) : (
    <Login {...appearance} />
  );
};
