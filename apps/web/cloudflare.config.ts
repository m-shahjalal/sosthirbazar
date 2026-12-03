import { defineConfig, defineWorker } from "cf/config";

export default defineConfig(({ mode }) => ({
  worker: defineWorker({
    name: mode === "staging" ? "bagdad-web-staging" : "bagdad-web-production",
    entrypoint: "@tanstack/react-start/server-entry",
    compatibilityDate: "2026-11-26",
    compatibilityFlags: ["nodejs_compat"],
    observability: { enabled: true },
  }),
}));
