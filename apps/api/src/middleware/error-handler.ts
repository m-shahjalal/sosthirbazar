import type { Context, ErrorHandler } from "hono"
import { HTTPException } from "hono/http-exception"

import { AppError, RateLimitedError } from "../lib/app-errors"
import type { AppEnv } from "../lib/types"

function logError(c: Context<AppEnv>, err: Error, status: number) {
  console.error(
    JSON.stringify({
      level: "error",
      msg: "request error",
      requestId: c.get("requestId"),
      method: c.req.method,
      path: new URL(c.req.url).pathname,
      status,
      error: {
        name: err.name,
        message: err.message,
        cause: String((err as { cause?: unknown }).cause ?? ""),
        stack: err.stack,
      },
    })
  )
}

export const errorHandler: ErrorHandler<AppEnv> = (err, c) => {
  if (err instanceof RateLimitedError) c.header("Retry-After", String(err.retryAfter))
  else if (err instanceof AppError && typeof err.details?.retryAfter === "number") c.header("Retry-After", String(err.details.retryAfter))
  if (err instanceof AppError) {
    if (err.status >= 500) logError(c, err, err.status)
    return c.json({ error: err.status >= 500 ? "Internal Server Error" : err.message, code: err.code, ...err.details, requestId: c.get("requestId") }, err.status)
  }
  if (err instanceof HTTPException) {
    return err.getResponse()
  }

  // Safety net for a constraint hit that no handler anticipated (for example a race on a unique value).
  const text = `${err.message} ${String((err as { cause?: unknown }).cause ?? "")}`
  if (/UNIQUE constraint failed/.test(text)) {
    return c.json({ error: "That value is already in use", code: "CONFLICT" }, 409)
  }
  if (/CHECK constraint failed|FOREIGN KEY constraint failed/.test(text)) {
    logError(c, err, 409)
    return c.json({ error: "The change conflicts with existing data or violates a rule", code: "CONSTRAINT_VIOLATION" }, 409)
  }

  logError(c, err, 500)
  return c.json({ error: "Internal Server Error", code: "INTERNAL_ERROR", requestId: c.get("requestId") }, 500)
}
