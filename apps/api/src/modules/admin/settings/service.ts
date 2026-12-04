import type { Bindings } from "../../../lib/types"

export const secretStatus = (env: Bindings) => ({
  metaAccessTokenConfigured: Boolean(env.META_ACCESS_TOKEN),
  tiktokAccessTokenConfigured: Boolean(env.TIKTOK_ACCESS_TOKEN),
  ga4ApiSecretConfigured: Boolean(env.GA4_API_SECRET),
})
