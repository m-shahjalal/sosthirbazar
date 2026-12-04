import { Hono } from "hono"
import { describe, expect, it, vi } from "vitest"

const session = vi.hoisted(() => ({ role: "staff" }))
vi.mock("./index", () => ({
  createAuth: () => ({ api: { getSession: async () => ({ user: { id: "u1", name: "U", email: "u@x.com", role: session.role } }) } }),
}))

import { requireAuth } from "./guard"

function app() {
  const hono = new Hono()
  hono.use("/admin/*", requireAuth({ matrix: true }) as never)
  hono.all("/admin/settings/tracking", (c) => c.json({ ok: true }))
  hono.all("/admin/products", (c) => c.json({ ok: true }))
  return hono
}

describe("requireAuth admin matrix on the routed path", () => {
  it("returns 403 for staff on every spelling of a settings write", async () => {
    session.role = "staff"
    for (const path of ["/admin/settings/tracking", "/admin/%73ettings/tracking", "/admin/%53ettings/tracking", "/admin//settings/tracking", "/admin/Settings/tracking", "/admin/unknown"]) {
      const res = await app().request(path, { method: "PUT" })
      expect(res.status, path).toBe(403)
    }
  })

  it("lets staff write products and the owner write settings", async () => {
    session.role = "staff"
    expect((await app().request("/admin/products", { method: "POST" })).status).toBe(200)
    session.role = "owner"
    expect((await app().request("/admin/settings/tracking", { method: "PUT" })).status).toBe(200)
  })
})
