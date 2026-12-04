import type { Bindings } from "../../../lib/types"
import { META_GRAPH_VERSION, isDevelopment } from "../../storefront/events/tracking/meta"

/** "••••a1b2": the last four characters only, and nothing for a token too short to show any. */
export function maskSecret(value: string | undefined): string | null {
  const secret = value?.trim()
  if (!secret) return null
  return secret.length > 8 ? `••••${secret.slice(-4)}` : "••••"
}

/** Which server-side tracking secrets are set. The values never leave the Worker. */
export const secretStatus = (env: Bindings) => ({
  metaAccessTokenConfigured: Boolean(env.META_ACCESS_TOKEN?.trim()),
  metaAccessTokenMasked: maskSecret(env.META_ACCESS_TOKEN),
  metaDevMock: isDevelopment(env) && !env.META_ACCESS_TOKEN?.trim(),
  graphVersion: META_GRAPH_VERSION,
  tiktokAccessTokenConfigured: Boolean(env.TIKTOK_ACCESS_TOKEN),
  ga4ApiSecretConfigured: Boolean(env.GA4_API_SECRET),
})
