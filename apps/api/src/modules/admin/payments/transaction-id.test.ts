import { describe, expect, it } from "vitest"

import { normalizeTransactionId } from "./transaction-id"

describe("normalizeTransactionId", () => {
  it("upper cases and removes surrounding and inner spaces", () => {
    expect(normalizeTransactionId("  9ab3xk21 ")).toBe("9AB3XK21")
    expect(normalizeTransactionId("9ab3 xk21")).toBe("9AB3XK21")
    expect(normalizeTransactionId("9AB3XK21")).toBe("9AB3XK21")
  })

  it("rejects empty, short, long and non alphanumeric input", () => {
    expect(normalizeTransactionId("")).toBeNull()
    expect(normalizeTransactionId("   ")).toBeNull()
    expect(normalizeTransactionId("ABC12")).toBeNull()
    expect(normalizeTransactionId("A".repeat(33))).toBeNull()
    expect(normalizeTransactionId("ABC-1234")).toBeNull()
    expect(normalizeTransactionId("ট্রান১২৩৪৫")).toBeNull()
  })
})
