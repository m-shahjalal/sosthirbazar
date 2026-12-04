import { describe, expect, it } from "vitest"

import { configProblems } from "../../config/env"
import { createSmsProvider, customerLoginEnabled } from "../../services/sms"
import { generateCode, hashCode, normalizeCode, otpPolicy, safeEqual, sha256Hex } from "./customer-auth"
import type { Bindings } from "../../lib/types"

const env = (extra: Partial<Bindings>) => ({ BETTER_AUTH_SECRET: "x".repeat(40), ...extra }) as unknown as Bindings

describe("one time codes", () => {
  it("are six digits, keep leading zeros and are not constant", () => {
    const codes = new Set(Array.from({ length: 200 }, generateCode))
    for (const code of codes) expect(code).toMatch(/^\d{6}$/)
    expect(codes.size).toBeGreaterThan(150)
  })
  it("accept Bangla digits and separators and refuse anything else", () => {
    expect(normalizeCode("১২৩ ৪৫৬")).toBe("123456")
    expect(normalizeCode("123-456")).toBe("123456")
    expect(normalizeCode("12345")).toBeNull()
    expect(normalizeCode("1234567")).toBeNull()
    expect(normalizeCode("12a456")).toBeNull()
  })
  it("hash with the secret and the phone, so a stolen hash is not portable", async () => {
    const a = await hashCode("s".repeat(32), "+8801712345678", "123456")
    expect(a).toHaveLength(64)
    expect(a).not.toBe(await hashCode("s".repeat(32), "+8801712345679", "123456"))
    expect(a).not.toBe(await hashCode("t".repeat(32), "+8801712345678", "123456"))
    expect(a).not.toContain("123456")
    expect(a).toBe(await hashCode("s".repeat(32), "+8801712345678", "123456"))
  })
  it("compare in constant time shape", async () => {
    expect(safeEqual(await sha256Hex("a"), await sha256Hex("a"))).toBe(true)
    expect(safeEqual(await sha256Hex("a"), await sha256Hex("b"))).toBe(false)
    expect(safeEqual("ab", "abc")).toBe(false)
  })
  it("policy matches the spec", () => {
    expect(otpPolicy).toMatchObject({ digits: 6, ttlSeconds: 300, maxAttempts: 5, lockSeconds: 900, resendSeconds: 60 })
  })
})

describe("SMS provider selection", () => {
  it("uses the console provider in development and says so", () => {
    expect(createSmsProvider(env({})).name).toBe("console")
    expect(customerLoginEnabled(env({}))).toBe(true)
  })
  it("refuses to build the console provider outside development", () => {
    expect(() => createSmsProvider(env({ ENVIRONMENT: "production", SMS_PROVIDER: "console" }))).toThrow(/development only/)
    expect(() => createSmsProvider(env({ ENVIRONMENT: "staging", SMS_PROVIDER: "console" }))).toThrow(/development only/)
  })
  it("has no provider and no login in production until one is set", () => {
    expect(customerLoginEnabled(env({ ENVIRONMENT: "production" }))).toBe(false)
    expect(customerLoginEnabled(env({ CUSTOMER_LOGIN: "off" }))).toBe(false)
  })
  it("builds the webhook provider only with its URL and token", () => {
    expect(() => createSmsProvider(env({ SMS_PROVIDER: "webhook" }))).toThrow()
    expect(createSmsProvider(env({ SMS_PROVIDER: "webhook", SMS_WEBHOOK_URL: "https://sms.example.com/send", SMS_WEBHOOK_TOKEN: "t" })).name).toBe("webhook")
  })
})

describe("config validation for customer login", () => {
  const deployed = { DB: {}, BUCKET: {}, BETTER_AUTH_SECRET: "x".repeat(40), BETTER_AUTH_URL: "https://api.example.com", CORS_ORIGIN: "https://www.example.com", ENVIRONMENT: "production" }
  const problems = (extra: Record<string, unknown>) => configProblems({ ...deployed, ...extra } as unknown as Bindings).join()
  it("requires a real provider or CUSTOMER_LOGIN=off in production and staging", () => {
    expect(problems({})).toContain("SMS_PROVIDER")
    expect(configProblems({ ...deployed, ENVIRONMENT: "staging" } as unknown as Bindings).join()).toContain("SMS_PROVIDER")
    expect(problems({ CUSTOMER_LOGIN: "off" })).toBe("")
  })
  it("rejects the console provider in production", () => {
    expect(problems({ SMS_PROVIDER: "console" })).toContain("console")
    expect(problems({ SMS_PROVIDER: "nope" })).toContain("SMS_PROVIDER")
  })
  it("needs the webhook URL (https) and token", () => {
    expect(problems({ SMS_PROVIDER: "webhook" })).toContain("SMS_WEBHOOK_URL")
    expect(problems({ SMS_PROVIDER: "webhook", SMS_WEBHOOK_URL: "http://sms.example.com" })).toContain("SMS_WEBHOOK_URL")
    expect(problems({ SMS_PROVIDER: "webhook", SMS_WEBHOOK_URL: "https://sms.example.com/send", SMS_WEBHOOK_TOKEN: "t" })).toBe("")
  })
  it("leaves development alone", () => {
    expect(configProblems({ ENVIRONMENT: "development" } as unknown as Bindings)).toEqual([])
  })
})
