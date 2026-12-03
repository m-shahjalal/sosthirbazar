import { bindings, defineConfig, defineWorker } from "cf/config";

// `--mode dev` targets the dev deployment (dev.sosthirbazar.com). The API base URL is
// inlined at build time from NEXT_PUBLIC_API_URL.
export default defineConfig((ctx) => ({
  worker: defineWorker({
    name: ctx.mode === "dev" ? "sosthirbazar-storefront-dev" : "sosthirbazar-storefront",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-11-26",
    compatibilityFlags: ["nodejs_compat"],
    ...(ctx.mode === "dev" ? { domains: ["dev.sosthirbazar.com"] } : {}),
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
