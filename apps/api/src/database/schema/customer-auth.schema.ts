import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { customers } from "./customer.schema"
import { createdAt } from "./shared"

/** Wrong guesses allowed against one code before the phone is locked (lib/customer-auth.ts). */
export const OTP_MAX_ATTEMPTS = 5

/**
 * The one live SMS code of a phone (a new send replaces it). Only an HMAC of the code is stored. `phone` is the key
 * and not a reference: a challenge exists before the customer row does. Expired rows are purged by the scheduled handler.
 */
export const customerOtpChallenges = sqliteTable(
  "customer_otp_challenges",
  {
    phone: text("phone").primaryKey(),
    codeHash: text("code_hash").notNull(),
    expiresAt: text("expires_at").notNull(),
    attempts: integer("attempts").notNull().default(0),
    /** Set when the attempts ran out; sends and verifies are refused until then. */
    lockedUntil: text("locked_until"),
    sentAt: text("sent_at").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    check("customer_otp_challenges_phone_check", sql`length(${table.phone}) = 14 AND ${table.phone} GLOB '+8801[3-9]*'`),
    check("customer_otp_challenges_hash_check", sql`length(${table.codeHash}) = 64`),
    check("customer_otp_challenges_attempts_check", sql`${table.attempts} BETWEEN 0 AND ${sql.raw(String(OTP_MAX_ATTEMPTS))}`),
  ],
)

/** Storefront customer sessions. Separate from the Better Auth `session` table (admin users): the two never mix. */
export const customerSessions = sqliteTable(
  "customer_sessions",
  {
    id: text("id").primaryKey(),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    /** Hex SHA-256 of the cookie token; the token itself is never stored. */
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: text("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("idx_customer_sessions_customer").on(table.customerId),
    index("idx_customer_sessions_expires").on(table.expiresAt),
    check("customer_sessions_hash_check", sql`length(${table.tokenHash}) = 64`),
  ],
)
