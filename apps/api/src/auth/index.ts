import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { admin } from "better-auth/plugins/admin"

import { createDb } from "../database/client"
import * as schema from "../database/schema"
import type { Bindings } from "../lib/types"
import { ac, roles } from "./permissions"

/**
 * Better Auth for the admin. One instance per request: the D1 binding only exists inside a request,
 * and the instance is cheap to build.
 *
 * - Email + password only. Sign-up is closed: accounts are created by `pnpm auth:create-owner`
 *   (owner) and by an owner (staff) with the same script.
 * - Roles live in `user.role` ("owner" | "staff") and are defined in permissions.ts, shared with the web
 *   app. The admin plugin adds user management and banning (a banned user cannot sign in, and banning
 *   revokes their sessions).
 * - Sign-in is rate limited with the database store (table `rate_limit`). The in-memory store is
 *   per isolate, so it resets on every cold start and is not shared between isolates; the database
 *   store is shared and costs one D1 read and write per sign-in attempt, which is fine for a login form.
 */
export function createAuth(env: Bindings) {
  const baseURL = env.BETTER_AUTH_URL ?? "http://localhost:4000"
  const secure = baseURL.startsWith("https://")
  const origins = (env.CORS_ORIGIN ?? "http://localhost:3000").split(",").map((origin) => origin.trim())

  return betterAuth({
    baseURL,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: origins,
    database: drizzleAdapter(createDb(env.DB), { provider: "sqlite", schema }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
    },
    plugins: [admin({ ac, roles, defaultRole: "staff", adminRoles: ["owner"] })],
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      modelName: "rateLimit",
      window: 60,
      max: 100,
      customRules: {
        // The admin SSR checks the session on every page load; with the library default (100 per minute per IP) normal
        // browsing came back 429 and looked like a logout. Reading a session is not a guessing surface: not limited.
        "/get-session": false,
        "/sign-in/email": { window: 60, max: 5 },
        "/request-password-reset": { window: 300, max: 3 },
      },
    },
    advanced: {
      useSecureCookies: secure,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure },
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"] },
      ...(env.AUTH_COOKIE_DOMAIN
        ? { crossSubDomainCookies: { enabled: true, domain: env.AUTH_COOKIE_DOMAIN } }
        : {}),
    },
  })
}

export type Auth = ReturnType<typeof createAuth>
