import type { MiddlewareHandler } from "hono"

import type { AppEnv } from "../lib/types"

/** Assigns a request id (cf-ray, x-request-id, or a UUID), echoes it, and emits one JSON log line per request. */
export const requestContext: MiddlewareHandler<AppEnv> = async (c, next) => {
  const start = Date.now()
  const requestId =
    c.req.header("cf-ray") ?? c.req.header("x-request-id")?.slice(0, 128) ?? crypto.randomUUID()
  c.set("requestId", requestId)
  await next()
  c.res.headers.set("x-request-id", requestId)
  console.log(
    JSON.stringify({
      level: "info",
      msg: "request",
      requestId,
      method: c.req.method,
      path: new URL(c.req.url).pathname,
      status: c.res.status,
      ms: Date.now() - start,
    })
  )
}
