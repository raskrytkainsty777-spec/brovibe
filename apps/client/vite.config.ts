import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/cabinet/",
  plugins: [react(), tailwindcss()],
  publicDir: "../admin/public",
  server: {
    proxy: {
      "/cabinet/api": "http://127.0.0.1:3000",
      "/v1": "http://127.0.0.1:3000",
    },
  },
  resolve: { tsconfigPaths: true },
});
