import { sessionClient } from "@client/api";
import { App } from "@client/app/app";
import { QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";

import "./styles.css";

const root = document.querySelector("#root");
if (root) {
  createRoot(root).render(
    <QueryClientProvider client={sessionClient}>
      <App />
    </QueryClientProvider>
  );
}
