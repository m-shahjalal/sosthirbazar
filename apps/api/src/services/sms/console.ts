import type { Bindings } from "../../lib/types"
import type { SmsProvider } from "./types"

/**
 * Development provider: prints the message (and so the one-time code) to the Worker log instead of sending it.
 * It refuses to exist outside `ENVIRONMENT=development`, so a deployed Worker can never log a code. Nothing else in
 * the API logs a code. Config validation (config/env.ts) also rejects it for staging and production.
 */
export function consoleSmsProvider(env: Bindings): SmsProvider {
  if ((env.ENVIRONMENT ?? "development") !== "development") {
    throw new Error("The console SMS provider is for development only")
  }
  return {
    name: "console",
    async send(message) {
      console.log(JSON.stringify({ level: "info", msg: "sms (console provider)", to: message.to, text: message.text }))
    },
  }
}
