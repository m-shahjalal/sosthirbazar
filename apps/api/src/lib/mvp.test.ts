import { describe, expect, it } from "vitest"

import { configProblems } from "../config/env"
import type { Bindings } from "./types"
import { hashRequest, idempotencyKeyPattern } from "./idempotency"
import { recheckPromo } from "../modules/admin/orders/edit-lines"
import { windowStart } from "./rate-limit"

describe("hashRequest", () => {
  it("does not depend on key order and tells bodies apart", async () => {
    expect(await hashRequest({ a: 1, b: [{ y: 1, x: 2 }] })).toBe(await hashRequest({ b: [{ x: 2, y: 1 }], a: 1 }))
    expect(await hashRequest({ a: 1 })).not.toBe(await hashRequest({ a: 2 }))
    expect(await hashRequest({ a: 1 })).toHaveLength(64)
  })
  it("accepts UUIDs and refuses short keys", () => {
    expect(idempotencyKeyPattern.test(crypto.randomUUID())).toBe(true)
    expect(idempotencyKeyPattern.test("short")).toBe(false)
    expect(idempotencyKeyPattern.test("x".repeat(65))).toBe(false)
  })
})

describe("windowStart", () => {
  it("floors to the window", () => {
    const start = windowStart(Date.UTC(2026, 11, 3, 10, 7, 30), 600)
    expect(new Date(start).toISOString()).toBe("2026-12-03T10:00:00.000Z")
    expect(windowStart(start + 599_999, 600)).toBe(start)
    expect(windowStart(start + 600_000, 600)).toBe(start + 600_000)
  })
})

describe("recheckPromo", () => {
  const promo = { type: "percentage" as const, value: 10, maxDiscountAmount: null, minOrderAmount: 30_000 }
  it("keeps a promo that still qualifies and reprices it", () => {
    expect(recheckPromo(promo, 45_000)).toEqual({ valid: true, discountAmount: 4_500, freeDelivery: false })
  })
  it("flags a promo below its minimum", () => {
    expect(recheckPromo(promo, 29_999)).toEqual({ valid: false, reason: "min_order" })
  })
  it("a free delivery code makes delivery free", () => {
    expect(recheckPromo({ type: "free_delivery", value: 0, maxDiscountAmount: null, minOrderAmount: 0 }, 100)).toEqual({ valid: true, discountAmount: 0, freeDelivery: true })
  })
})

describe("configProblems", () => {
  const good = { DB: {}, BUCKET: {}, BETTER_AUTH_SECRET: "x".repeat(40), BETTER_AUTH_URL: "https://api.example.com", CORS_ORIGIN: "https://admin.example.com,https://www.example.com", ENVIRONMENT: "production", CUSTOMER_LOGIN: "off" } as unknown as Bindings
  it("development needs nothing", () => {
    expect(configProblems({ ENVIRONMENT: undefined } as unknown as Bindings)).toEqual([])
  })
  it("production passes with everything set", () => {
    expect(configProblems({ ...good })).toEqual([])
  })
  it("names the missing variable", () => {
    expect(configProblems({ ...good, BETTER_AUTH_SECRET: undefined as never }).join()).toContain("BETTER_AUTH_SECRET")
    expect(configProblems({ ...good, BETTER_AUTH_SECRET: "short" }).join()).toContain("BETTER_AUTH_SECRET")
  })
  it("refuses localhost and http origins in production", () => {
    expect(configProblems({ ...good, CORS_ORIGIN: "http://localhost:3000" }).join()).toContain("CORS_ORIGIN")
    expect(configProblems({ ...good, BETTER_AUTH_URL: "http://api.example.com" }).join()).toContain("BETTER_AUTH_URL")
  })
  it("refuses an unknown environment", () => {
    expect(configProblems({ ...good, ENVIRONMENT: "prod" })[0]).toContain("ENVIRONMENT")
  })
})
