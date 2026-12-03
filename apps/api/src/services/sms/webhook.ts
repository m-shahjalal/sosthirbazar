import type { Bindings } from "../../lib/types"
import { type SmsProvider, SmsDeliveryError } from "./types"

/**
 * Generic HTTP adapter: POST {"to": "+8801...", "text": "..."} to SMS_WEBHOOK_URL with
 * `Authorization: Bearer SMS_WEBHOOK_TOKEN`. Any 2xx counts as accepted. A vendor with another request shape gets
 * its own file next to this one; the URL and token are Worker secrets.
 */
export function webhookSmsProvider(env: Bindings): SmsProvider {
  const url = env.SMS_WEBHOOK_URL
  const token = env.SMS_WEBHOOK_TOKEN
  if (!url || !token) throw new Error("SMS_WEBHOOK_URL and SMS_WEBHOOK_TOKEN are required for the webhook SMS provider")
  return {
    name: "webhook",
    async send(message) {
      let response: Response
      try {
        response = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
          body: JSON.stringify(message),
          signal: AbortSignal.timeout(8000),
        })
      } catch (error) {
        throw new SmsDeliveryError("SMS gateway unreachable", { cause: error })
      }
      if (!response.ok) throw new SmsDeliveryError(`SMS gateway answered ${response.status}`)
    },
  }
}
