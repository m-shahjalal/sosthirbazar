import { createServerFn } from "@tanstack/react-start"
import { getRequestHeader } from "@tanstack/react-start/server"

import { authClient } from "./auth-client"

export type Role = "owner" | "staff"
export interface SessionUser {
  id: string
  name: string
  email: string
  role: Role
}

const apiBase = import.meta.env.VITE_API_URL ?? "http://localhost:4000"

/** Reads the session from the API, forwarding the browser's cookie. Null when signed out. */
export const getSession = createServerFn().handler(async (): Promise<SessionUser | null> => {
  const cookie = getRequestHeader("cookie")
  if (!cookie) return null
  try {
    const response = await fetch(`${apiBase}/api/auth/get-session`, { headers: { cookie } })
    if (!response.ok) return null
    const data = (await response.json()) as { user?: Partial<SessionUser> } | null
    const user = data?.user
    if (!user?.id) return null
    return {
      id: user.id,
      name: user.name ?? "",
      email: user.email ?? "",
      role: user.role === "owner" ? "owner" : "staff",
    }
  } catch {
    return null
  }
})

/**
 * Whether a role may do something, e.g. can(role, "settings.write"). Uses the same role definitions
 * as the API (apps/api/src/auth/permissions.ts), which is the real check; this only decides what to show.
 */
export function can(role: Role | undefined, permission: string): boolean {
  if (!role) return false
  const [resource = "", action = ""] = permission.split(".")
  return authClient.admin.checkRolePermission({ role, permissions: { [resource]: [action] } as never })
}

/** Only follow same-site paths after sign-in. */
export function safeRedirect(value: unknown): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/"
}
