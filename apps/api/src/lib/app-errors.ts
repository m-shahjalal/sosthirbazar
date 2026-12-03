import type { ContentfulStatusCode } from "hono/utils/http-status"

export class AppError extends Error {
  readonly status: ContentfulStatusCode
  readonly code: string
  /** Extra fields for the client (for example which variant row a SKU conflict is about). */
  readonly details: Record<string, unknown> | undefined

  constructor(
    message: string,
    status: ContentfulStatusCode = 500,
    code = "INTERNAL_ERROR",
    details?: Record<string, unknown>
  ) {
    super(message)
    this.name = "AppError"
    this.status = status
    this.code = code
    this.details = details
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(message, 404, "NOT_FOUND")
  }
}

export class BadRequestError extends AppError {
  constructor(message = "Bad request", code = "BAD_REQUEST", details?: Record<string, unknown>) {
    super(message, 400, code, details)
  }
}

export class ConflictError extends AppError {
  constructor(message = "Conflict", code = "CONFLICT", details?: Record<string, unknown>) {
    super(message, 409, code, details)
  }
}

/** 429. The error handler adds the Retry-After header. */
export class RateLimitedError extends AppError {
  readonly retryAfter: number

  constructor(retryAfter: number) {
    super("Too many requests. Please wait and try again.", 429, "RATE_LIMITED", { retryAfter })
    this.retryAfter = retryAfter
  }
}
