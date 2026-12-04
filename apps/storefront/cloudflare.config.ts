import { bindings, defineConfig, defineWorker } from "cf/config";

// Select the deployment with `vite build --mode dev|staging|production` and `cf deploy --prebuilt`.
// NEXT_PUBLIC_API_URL is inlined at build time (set per GitHub environment).
const hosts: Record<string, string> = {
  dev: "dev.sosthirbazar.com",
  staging: "staging.sosthirbazar.com",
  production: "www.sosthirbazar.com",
}

export default defineConfig(({ mode = "" }) => ({
  worker: defineWorker({
    name: mode in hosts ? `sosthirbazar-storefront-${mode}` : "storefront",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-11-26",
    compatibilityFlags: ["nodejs_compat"],
    ...(mode in hosts ? { domains: [hosts[mode]] } : {}),
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      IMAGES: bindings.images(),
    },
  }),
}));
