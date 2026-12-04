import type { Context } from "hono"
import { deleteCookie } from "hono/cookie"

import type { AppEnv } from "../../lib/types"
import { CUSTOMER_COOKIE } from "./customer-auth"

export function cookieOptions(env: AppEnv["Bindings"]) {
  const secure = (env.BETTER_AUTH_URL ?? "http://localhost:4000").startsWith("https://")
  return { httpOnly: true, sameSite: "Lax" as const, secure, path: "/", ...(env.AUTH_COOKIE_DOMAIN ? { domain: env.AUTH_COOKIE_DOMAIN } : {}) }
}

export function clearSession(c: Context<AppEnv>) {
  const { path, domain } = { ...cookieOptions(c.env) }
  deleteCookie(c, CUSTOMER_COOKIE, { path, ...(domain ? { domain } : {}) })
}
