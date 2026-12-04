import { describe, expect, it } from "vitest"

import { app } from "./index"
import { requiredFor } from "./auth/permissions"

/** Every registered route (method + path). A refactor that moves, drops or renames a route fails here. */
const table = () =>
  [...new Set(app.routes.filter((r) => r.method !== "ALL").map((r) => `${r.method} ${r.path}`))].sort()

describe("route table", () => {
  it("matches the snapshot", () => {
    expect(table()).toMatchSnapshot()
  })

  it("admin permission mapping is unchanged", () => {
    const admin = table()
      .filter((l) => l.split(" ")[1]?.startsWith("/admin"))
      .map((l) => {
        const [method = "", path = ""] = l.split(" ")
        return `${l} -> ${JSON.stringify(requiredFor(method, path.replace(/^\/admin/, "")))}`
      })
    expect(admin).toMatchSnapshot()
  })
})
