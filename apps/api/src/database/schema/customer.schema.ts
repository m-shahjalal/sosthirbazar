import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { deliveryZones } from "./delivery-zone.schema"
import { createdAt, oneOf, updatedAt } from "./shared"

export const customerStatuses = ["active", "blocked"] as const

export const customers = sqliteTable(
  "customers",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone").notNull().unique(),
    status: text("status", { enum: customerStatuses }).notNull().default("active"),
    /** When the customer first proved the phone with an SMS code (storefront account). NULL for a guest customer. */
    accountCreatedAt: text("account_created_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("uq_customers_email").on(sql`lower(${table.email})`),
    check("customers_status_check", oneOf(table.status, customerStatuses)),
  ],
)

export const addresses = sqliteTable(
  "addresses",
  {
    id: text("id").primaryKey(),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    label: text("label").notNull().default("Home"),
    addressLine1: text("address_line1").notNull(),
    addressLine2: text("address_line2"),
    /** The delivery zone holds the area and city; they are not repeated here. */
    deliveryZoneId: text("delivery_zone_id")
      .notNull()
      .references(() => deliveryZones.id, { onDelete: "restrict" }),
    postalCode: text("postal_code"),
    isDefault: integer("is_default", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [
    index("idx_addresses_customer").on(table.customerId),
    index("idx_addresses_zone").on(table.deliveryZoneId),
    /** Target of orders' composite foreign key (shipping_address_id, delivery_zone_id). */
    uniqueIndex("uq_addresses_id_zone").on(table.id, table.deliveryZoneId),
    uniqueIndex("uq_addresses_customer_line_zone").on(table.customerId, table.addressLine1, table.deliveryZoneId),
    uniqueIndex("uq_addresses_default").on(table.customerId).where(sql`${table.isDefault} = 1`),
  ],
)
