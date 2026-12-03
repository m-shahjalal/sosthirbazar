import { createAccessControl } from "better-auth/plugins/access"
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access"

/**
 * The one source of truth for who may do what in the admin. Imported by the API (Better Auth admin
 * plugin and the /admin guard) and by the web app (`adminClient` and `can`), so the two cannot drift.
 *
 * `user` and `session` come from the admin plugin (list, ban, set-role, ...); the rest are the store's
 * own resources. Owner can do everything. Staff can read everything and write products, orders and
 * categories; they cannot delete products, write discounts, change settings, edit delivery zones or change the online
 * store (menus, collections, homepage), which they can only read.
 */
export const statements = {
  ...defaultStatements,
  product: ["read", "write", "delete"],
  order: ["read", "write"],
  category: ["read", "write"],
  discount: ["read", "write"],
  settings: ["read", "write"],
  deliveryZone: ["read", "write"],
  report: ["read"],
  storefront: ["read", "write"],
} as const

export const ac = createAccessControl(statements)

export const owner = ac.newRole({
  ...adminAc.statements,
  product: ["read", "write", "delete"],
  order: ["read", "write"],
  category: ["read", "write"],
  discount: ["read", "write"],
  settings: ["read", "write"],
  deliveryZone: ["read", "write"],
  report: ["read"],
  storefront: ["read", "write"],
})

export const staff = ac.newRole({
  product: ["read", "write"],
  order: ["read", "write"],
  category: ["read", "write"],
  discount: ["read"],
  settings: ["read"],
  deliveryZone: ["read"],
  report: ["read"],
  storefront: ["read"],
})

export const roles = { owner, staff }
export type Role = keyof typeof roles
export type Permissions = { [K in keyof typeof statements]?: (typeof statements)[K][number][] }

/** Unknown or missing roles are staff, the least privileged. */
export const toRole = (value: unknown): Role => (value === "owner" ? "owner" : "staff")

/** Synchronous check against the role definitions (no database). */
export function roleCan(role: unknown, permissions: Permissions): boolean {
  return roles[toRole(role)].authorize(permissions as never).success
}

/** "product.delete" style strings used by the web UI, as a permission request. */
export function parsePermission(permission: string): Permissions {
  const [resource = "", action = ""] = permission.split(".")
  return { [resource]: [action] } as Permissions
}

/**
 * What /admin/<path> needs. Paths outside the table (nothing today) need only a signed-in user.
 * Reads need `read`, every other method `write` (and DELETE /products/:id needs `delete`).
 */
export function requiredFor(method: string, path: string): Permissions | null {
  const read = method === "GET" || method === "HEAD"
  const action = read ? "read" : "write"
  if (method === "DELETE" && /^\/products\/[^/]+\/?$/.test(path)) return { product: ["delete"] }
  const segment = path.split("/")[1]
  switch (segment) {
    case "products":
    case "variants":
    case "inventory":
    case "stock":
      return { product: [action] }
    case "orders":
    case "customers":
      return { order: [action] }
    case "categories":
      return { category: [action] }
    case "discounts":
      return { discount: [action] }
    case "settings":
      return { settings: [action] }
    case "delivery-zones":
      return { deliveryZone: [action] }
    case "analytics":
      return { report: ["read"] }
    case "menus":
    case "storefront":
    case "collections":
    case "pages":
      return { storefront: [action] }
    default:
      return null
  }
}
