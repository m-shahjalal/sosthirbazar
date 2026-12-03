import type { Bindings } from "../../lib/types"
import { consoleSmsProvider } from "./console"
import type { SmsProvider } from "./types"
import { webhookSmsProvider } from "./webhook"

export { SmsDeliveryError, type SmsMessage, type SmsProvider } from "./types"

type Factory = (env: Bindings) => SmsProvider

/** Real providers need their secrets; `console` is development only (it prints the text). */
export const providers: Record<string, Factory> = {
  console: consoleSmsProvider,
  webhook: webhookSmsProvider,
}

export const realProviders = Object.keys(providers).filter((name) => name !== "console")

/** development: console unless SMS_PROVIDER says otherwise. Staging and production: only an explicit real provider. */
export function smsProviderName(env: Bindings): string | null {
  const development = (env.ENVIRONMENT ?? "development") === "development"
  return env.SMS_PROVIDER?.trim() || (development ? "console" : null)
}

/** Whether storefront customers can sign in at all (CUSTOMER_LOGIN=off switches it off everywhere). */
export function customerLoginEnabled(env: Bindings): boolean {
  return env.CUSTOMER_LOGIN?.trim().toLowerCase() !== "off" && smsProviderName(env) !== null
}

export function createSmsProvider(env: Bindings): SmsProvider {
  const name = smsProviderName(env)
  const factory = name ? providers[name] : undefined
  if (!factory) throw new Error(`SMS provider ${name ?? "(none)"} is not configured`)
  return factory(env)
}
