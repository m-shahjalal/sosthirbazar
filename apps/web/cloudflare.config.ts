import { defineConfig, defineWorker } from "cf/config"

// Select the deployment with `vite build --mode dev|staging|production` and `cf deploy --prebuilt`.
// VITE_API_URL / VITE_STOREFRONT_URL are inlined at build time (set per GitHub environment).
const hosts: Record<string, string> = {
  dev: "dev-admin.sosthirbazar.com",
  staging: "staging-admin.sosthirbazar.com",
  production: "admin.sosthirbazar.com",
}

export default defineConfig(({ mode = "" }) => ({
  worker: defineWorker({
    name: `sosthirbazar-web-${mode in hosts ? mode : "production"}`,
    entrypoint: "@tanstack/react-start/server-entry",
    compatibilityDate: "2026-11-26",
    compatibilityFlags: ["nodejs_compat"],
    observability: { enabled: true },
    ...(mode in hosts ? { domains: [hosts[mode]] } : {}),
  }),
}))
