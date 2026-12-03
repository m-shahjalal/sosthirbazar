import { describe, expect, it } from "vitest"

import { parsePermission, requiredFor, roleCan } from "./permissions"

describe("storefront permission", () => {
  it("maps the online store admin paths to the storefront resource", () => {
    for (const path of ["/menus", "/menus/main", "/menus/link-targets", "/collections", "/collections/abc/products", "/pages/home", "/pages/home/publish", "/storefront/nav", "/storefront/stats"]) {
      expect(requiredFor("GET", path)).toEqual({ storefront: ["read"] })
      expect(requiredFor("PUT", path)).toEqual({ storefront: ["write"] })
      expect(requiredFor("POST", path)).toEqual({ storefront: ["write"] })
      expect(requiredFor("DELETE", path)).toEqual({ storefront: ["write"] })
    }
  })

  it("lets the owner read and write and the staff only read", () => {
    expect(roleCan("owner", parsePermission("storefront.read"))).toBe(true)
    expect(roleCan("owner", parsePermission("storefront.write"))).toBe(true)
    expect(roleCan("staff", parsePermission("storefront.read"))).toBe(true)
    expect(roleCan("staff", parsePermission("storefront.write"))).toBe(false)
  })

  it("treats an unknown role as staff", () => {
    expect(roleCan("something", parsePermission("storefront.write"))).toBe(false)
    expect(roleCan(undefined, parsePermission("storefront.read"))).toBe(true)
  })

  it("keeps the categories on their own resource and the other paths unchanged", () => {
    expect(requiredFor("GET", "/categories")).toEqual({ category: ["read"] })
    expect(requiredFor("PATCH", "/categories/abc")).toEqual({ category: ["write"] })
    expect(requiredFor("DELETE", "/products/abc")).toEqual({ product: ["delete"] })
    expect(roleCan("staff", parsePermission("category.write"))).toBe(true)
  })
})
