import { defaultLocale, isLocale, messages } from "@sosthirbazar/i18n"
import { redirect } from "@tanstack/react-router"

const apiBase = import.meta.env.VITE_API_URL ?? "http://localhost:4000"


export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
    /** The rest of the error body, for example `variantIndex` of a SKU conflict. */
    readonly details: Record<string, unknown> = {},
  ) {
    super(message)
    this.name = "ApiError"
  }
}

/** Language of the browser's saved preference, for texts that are made outside React. */
function browserMessages() {
  const match = typeof document === "undefined" ? null : document.cookie.match(/(?:^|; )locale=([^;]*)/)
  const locale = match?.[1] && isLocale(match[1]) ? match[1] : defaultLocale
  return messages[locale].admin
}

async function request<T>(method: string, path: string, body?: unknown, extraHeaders?: Record<string, string>): Promise<T> {
  // credentials: "include" sends the session cookie to the API origin from the browser.
  const init: RequestInit = { method, credentials: "include" }
  if (import.meta.env.SSR) {
    // Server rendering: forward the visitor's cookie so admin loaders are authenticated.
    const { getRequestHeader } = await import("@tanstack/react-start/server")
    const cookie = getRequestHeader("cookie")
    if (cookie) init.headers = { cookie }
  }
  if (body instanceof FormData) init.body = body
  else if (body !== undefined) {
    init.body = JSON.stringify(body)
    init.headers = { ...(init.headers as Record<string, string> | undefined), "Content-Type": "application/json" }
  }
  if (extraHeaders) init.headers = { ...(init.headers as Record<string, string> | undefined), ...extraHeaders }
  const response = await fetch(`${apiBase}${path}`, init)
  if (!response.ok) {
    const detail = (await response.json().catch(() => null)) as ({ message?: string; error?: string; code?: string } & Record<string, unknown>) | null
    if (response.status === 401 && path !== "/api/auth/sign-in/email") {
      // The session ended. Loaders redirect through the router; the browser navigates.
      const target = typeof window === "undefined" ? "/" : `${window.location.pathname}${window.location.search}`
      if (typeof window !== "undefined") {
        window.location.assign(`/login?redirect=${encodeURIComponent(target)}&expired=1`)
      } else {
        throw redirect({ to: "/login", search: { redirect: target } })
      }
    }
    if (response.status === 403) {
      throw new ApiError(403, browserMessages().user.forbidden, detail?.code ?? "FORBIDDEN")
    }
    throw new ApiError(response.status, detail?.message ?? detail?.error ?? `Request failed (${response.status})`, detail?.code, detail ?? {})
  }
  return (await response.json()) as T
}

export const api = {
  base: apiBase,
  get: <T>(path: string) => request<T>("GET", path),
  /** `idempotencyKey` makes a retry of the same attempt return the first result (order placement). */
  post: <T>(path: string, body?: unknown, idempotencyKey?: string) => request<T>("POST", path, body, idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, body),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
  delete: <T>(path: string) => request<T>("DELETE", path),
}

/** Absolute URL for a media key or path returned by the API. */
export function mediaUrl(value: string | null | undefined): string | undefined {
  if (!value) return undefined
  return /^https?:\/\//.test(value) ? value : `${apiBase}${value.startsWith("/") ? "" : "/"}${value}`
}
