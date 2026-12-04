import type { MiddlewareHandler } from "hono"

import type { AppEnv } from "../lib/types"
import { createAuth } from "./index"
import { requiredFor, roleCan, toRole } from "./permissions"
import type { AuthUser } from "./roles"

declare module "hono" {
  interface ContextVariableMap {
    authUser: AuthUser
  }
}

function deny(c: Parameters<MiddlewareHandler>[0], status: 401 | 403, error: string, code: string) {
  return c.json({ error, code }, status)
}

/** Requires a signed-in user (401 otherwise) and, for /admin, checks the role's permissions (403, see permissions.ts). */
export function requireAuth(options: { matrix?: boolean } = {}): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    // CORS preflights carry no cookie and are answered by the CORS middleware first.
    if (c.req.method === "OPTIONS") return next()

    const session = await createAuth(c.env).api.getSession({ headers: c.req.raw.headers })
    if (!session) return deny(c, 401, "Sign in required", "UNAUTHENTICATED")

    const role = toRole(session.user.role)
    const user: AuthUser = { id: session.user.id, name: session.user.name, email: session.user.email, role }
    c.set("authUser", user)

    if (options.matrix) {
      // c.req.path is the decoded path Hono routes on (c.req.url stays percent-encoded and would let /admin/%73ettings through).
      const path = c.req.path.replace(/^\/admin/i, "")
      const needed = requiredFor(c.req.method, path)
      if (!roleCan(role, needed)) return deny(c, 403, "You are not allowed to do this", "FORBIDDEN")
    }
    return next()
  }
}
