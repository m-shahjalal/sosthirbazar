import type { Bindings } from "../../../../lib/types"
import type { TrackingConfig } from "../../../admin/settings/store"
import { sendGa4Event } from "./ga4"
import { devMockFetcher, isDevelopment, sendMetaEvent, type Sleep } from "./meta"
import { sendTiktokEvent } from "./tiktok"
import type { Fetcher, ServerEvent } from "./types"

/** Third-party trackers and server-side events are allowed when the store does not ask, or the visitor said yes. */
export function consentAllows(tracking: Pick<TrackingConfig, "requireConsent">, consent: boolean): boolean {
  return !tracking.requireConsent || consent
}

export interface Dispatched {
  meta: boolean
  tiktok: boolean
  ga4: boolean
}

/** Fans one event out to every server-side destination that is set up. Without consent nothing is sent. */
export async function dispatchServerEvent(input: {
  env: Pick<Bindings, "META_ACCESS_TOKEN" | "TIKTOK_ACCESS_TOKEN" | "GA4_API_SECRET" | "ENVIRONMENT">
  tracking: TrackingConfig
  consent: boolean
  event: ServerEvent
  fetcher?: Fetcher
  sleep?: Sleep
  requestId?: string | undefined
}): Promise<Dispatched> {
  const none = { meta: false, tiktok: false, ga4: false }
  if (!consentAllows(input.tracking, input.consent)) return none
  const { tracking, event, env } = input
  const fetcher = input.fetcher
  // Development without a token logs the Meta call instead of sending it (see `devMockFetcher`).
  const metaMock = isDevelopment(env) && !env.META_ACCESS_TOKEN?.trim()
  const [meta, tiktok, ga4] = await Promise.all([
    sendMetaEvent({ tracking, accessToken: metaMock ? "dev-mock" : env.META_ACCESS_TOKEN, event, requestId: input.requestId, ...(metaMock ? { fetcher: devMockFetcher } : fetcher ? { fetcher } : {}), ...(input.sleep ? { sleep: input.sleep } : {}) }),
    sendTiktokEvent({ tracking, accessToken: env.TIKTOK_ACCESS_TOKEN, event, ...(fetcher ? { fetcher } : {}) }),
    sendGa4Event({ tracking, apiSecret: env.GA4_API_SECRET, event, ...(fetcher ? { fetcher } : {}) }),
  ])
  return { meta, tiktok, ga4 }
}
