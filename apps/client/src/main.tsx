import { sessionClient } from "@client/api";
import { App } from "@client/app/app";
import { initialTheme } from "@client/app/theme";
import { QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";

import "./styles.css";

document.documentElement.dataset.theme = initialTheme();

const root = document.querySelector("#root");
if (root) {
  createRoot(root).render(
    <QueryClientProvider client={sessionClient}>
      <App />
    </QueryClientProvider>
  );
}
