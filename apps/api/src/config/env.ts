import { z } from "zod"

import type { Bindings } from "../lib/types"
import { realProviders } from "../services/sms"

/**
 * Startup validation of the Worker configuration. `ENVIRONMENT` is development (the default, plain `wrangler dev`),
 * staging or production. Staging and production refuse to serve until the secrets and origins are right, so a
 * forgotten `wrangler secret put` shows up on the first request instead of as a confusing auth failure later.
 */
const origin = z
  .string()
  .url()
  .refine((value) => value.startsWith("https://"), "must be https")
  .refine((value) => !/localhost|127\.0\.0\.1|\*/.test(value), "must not be localhost or a wildcard")

const deployed = z.object({
  BETTER_AUTH_SECRET: z.string().min(32, "at least 32 characters").refine((value) => !/^change-me/i.test(value), "is still the example value"),
  BETTER_AUTH_URL: origin,
  CORS_ORIGIN: z.string().min(1).refine((value) => value.split(",").every((part) => origin.safeParse(part.trim()).success), "every origin must be https and not localhost"),
  DB: z.custom((value) => value !== undefined && value !== null, "D1 binding missing"),
  BUCKET: z.custom((value) => value !== undefined && value !== null, "R2 binding missing"),
})

/** Customer login sends real SMS: staging and production need a real provider with its secrets, or CUSTOMER_LOGIN=off. */
function smsProblems(env: Bindings): string[] {
  if (env.CUSTOMER_LOGIN?.trim().toLowerCase() === "off") return []
  const provider = env.SMS_PROVIDER?.trim()
  if (!provider) return [`SMS_PROVIDER (set one of ${realProviders.join(", ")}, or CUSTOMER_LOGIN=off)`]
  if (!realProviders.includes(provider)) return [`SMS_PROVIDER (must be one of ${realProviders.join(", ")} here, not "${provider}")`]
  if (provider === "webhook") {
    const problems: string[] = []
    if (!env.SMS_WEBHOOK_URL || !/^https:\/\//.test(env.SMS_WEBHOOK_URL)) problems.push("SMS_WEBHOOK_URL (https URL required)")
    if (!env.SMS_WEBHOOK_TOKEN) problems.push("SMS_WEBHOOK_TOKEN (required)")
    return problems
  }
  return []
}

/** Cache purge needs a zone and a token together; the preview secret must be strong; image resizing is on or off. */
function storefrontProblems(env: Bindings): string[] {
  const problems: string[] = []
  const zones = (env.CF_ZONE_IDS ?? "").trim()
  if (zones && !env.CF_PURGE_TOKEN) problems.push("CF_PURGE_TOKEN (required when CF_ZONE_IDS is set)")
  if (!zones && env.CF_PURGE_TOKEN) problems.push("CF_ZONE_IDS (required when CF_PURGE_TOKEN is set)")
  if (env.PREVIEW_SECRET !== undefined && env.PREVIEW_SECRET.length < 32) problems.push("PREVIEW_SECRET (at least 32 characters)")
  if (env.IMAGE_RESIZING !== undefined && !["on", "off"].includes(env.IMAGE_RESIZING)) problems.push("IMAGE_RESIZING (on or off)")
  if (env.STOREFRONT_ORIGIN !== undefined && !origin.safeParse(env.STOREFRONT_ORIGIN).success) problems.push("STOREFRONT_ORIGIN (an https origin, not localhost)")
  return problems
}

const cache = new WeakMap<object, string[]>()

/** Names of the variables that are missing or invalid (empty when the configuration is fine). */
export function configProblems(env: Bindings): string[] {
  const known = cache.get(env)
  if (known) return known
  const problems: string[] = []
  const environment = env.ENVIRONMENT ?? "development"
  if (!["development", "staging", "production"].includes(environment)) problems.push("ENVIRONMENT (development, staging or production)")
  if (environment !== "development") {
    const result = deployed.safeParse(env)
    if (!result.success) for (const issue of result.error.issues) problems.push(`${issue.path.join(".")} (${issue.message})`)
    problems.push(...smsProblems(env), ...storefrontProblems(env))
  }
  cache.set(env, problems)
  return problems
}
