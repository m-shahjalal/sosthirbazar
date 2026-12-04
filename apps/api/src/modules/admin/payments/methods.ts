import { z } from "@hono/zod-openapi"
import { asc, eq, sql } from "drizzle-orm"
import type { BatchItem } from "drizzle-orm/batch"

import type { Db } from "../../../database/client"
import { paymentAccountTypes, paymentFeeTypes, paymentMethodSettings, type PaymentFeeType } from "../../../database/schema"
import { BadRequestError, ConflictError } from "../../../lib/app-errors"
import { fromPaisa, toPaisa } from "../../../lib/money"
import { basisPointsToPercent, percentToBasisPoints } from "./fee"
import { normalizePhone } from "../../../lib/phone"
import { nowIso } from "../../../lib/time"

/**
 * Payment methods: cash on delivery (the `cod` row) plus manual mobile banking. The admin saves the whole list
 * at once. Over HTTP a fixed fee is taka and a percent fee is a decimal percent (1.5); the database stores
 * paisa and basis points (lib/payment-fee.ts).
 */

const maxMethods = 20
const text = (max: number) => z.string().trim().max(max)

export const paymentMethodInputSchema = z.object({
  code: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,31}$/, "Use lowercase letters, digits, hyphen or underscore"),
  nameBn: text(60).min(1),
  nameEn: text(60).min(1),
  merchantNumber: text(30).nullable(),
  accountType: z.enum(paymentAccountTypes).nullable(),
  instructionsBn: text(1000).nullable(),
  instructionsEn: text(1000).nullable(),
  feeType: z.enum(paymentFeeTypes),
  feeValue: z.number().min(0).max(100_000),
  enabled: z.boolean(),
})
export type PaymentMethodInput = z.infer<typeof paymentMethodInputSchema>

export const paymentMethodsSchema = z.object({ methods: z.array(paymentMethodInputSchema).min(1).max(maxMethods) })

export const paymentMethodResponseSchema = paymentMethodInputSchema.extend({
  kind: z.enum(["cod", "manual"]),
  sortOrder: z.number(),
  paymentCount: z.number(),
})
export const paymentMethodsResponseSchema = z.object({ methods: z.array(paymentMethodResponseSchema) })

export const publicPaymentMethodSchema = z.object({
  code: z.string(),
  kind: z.enum(["cod", "manual"]),
  nameBn: z.string(),
  nameEn: z.string(),
  merchantNumber: z.string().nullable(),
  accountType: z.enum(paymentAccountTypes).nullable(),
  instructionsBn: z.string().nullable(),
  instructionsEn: z.string().nullable(),
  feeType: z.enum(paymentFeeTypes),
  /** Taka for fixed, a decimal percent for percent, 0 for none. */
  feeValue: z.number(),
})

/** The fee as people read it: taka for fixed, percent for percent. */
const feeForHuman = (type: PaymentFeeType, stored: number) => (type === "fixed" ? fromPaisa(stored) : type === "percent" ? basisPointsToPercent(stored) : 0)

export async function readPaymentMethods(db: Db) {
  const rows = await db
    .select({
      code: paymentMethodSettings.code,
      kind: paymentMethodSettings.kind,
      nameBn: paymentMethodSettings.nameBn,
      nameEn: paymentMethodSettings.nameEn,
      merchantNumber: paymentMethodSettings.merchantNumber,
      accountType: paymentMethodSettings.accountType,
      instructionsBn: paymentMethodSettings.instructionsBn,
      instructionsEn: paymentMethodSettings.instructionsEn,
      feeType: paymentMethodSettings.feeType,
      feeValue: paymentMethodSettings.feeValue,
      enabled: paymentMethodSettings.enabled,
      sortOrder: paymentMethodSettings.sortOrder,
      paymentCount: sql<number>`(select count(*) from payments p where p.provider = payment_methods.code)`.mapWith(Number),
    })
    .from(paymentMethodSettings)
    .orderBy(asc(paymentMethodSettings.sortOrder), asc(paymentMethodSettings.code))
  return rows.map((row) => ({ ...row, feeValue: feeForHuman(row.feeType, row.feeValue) }))
}

/** Enabled methods with only what a customer may see. */
export async function readPublicPaymentMethods(db: Db) {
  const rows = await db
    .select({
      code: paymentMethodSettings.code,
      kind: paymentMethodSettings.kind,
      nameBn: paymentMethodSettings.nameBn,
      nameEn: paymentMethodSettings.nameEn,
      merchantNumber: paymentMethodSettings.merchantNumber,
      accountType: paymentMethodSettings.accountType,
      instructionsBn: paymentMethodSettings.instructionsBn,
      instructionsEn: paymentMethodSettings.instructionsEn,
      feeType: paymentMethodSettings.feeType,
      feeValue: paymentMethodSettings.feeValue,
    })
    .from(paymentMethodSettings)
    .where(eq(paymentMethodSettings.enabled, true))
    .orderBy(asc(paymentMethodSettings.sortOrder), asc(paymentMethodSettings.code))
  return rows.map((row) => ({ ...row, feeValue: feeForHuman(row.feeType, row.feeValue) }))
}

/** The row the order is placed with: the method must exist and be enabled. */
export function readPaymentMethod(db: Db, code: string) {
  return db.select().from(paymentMethodSettings).where(eq(paymentMethodSettings.code, code)).get()
}

/** A Bangladeshi mobile number as customers read it (01712345678). The same number the API normalises to +8801712345678. */
export const nationalNumber = (e164: string) => `0${e164.slice(4)}`

function invalid(message: string, code: string, details: Record<string, unknown>): never {
  throw new BadRequestError(message, code, details)
}

/** The rules the table CHECKs enforce, as messages that name the method. Returns the rows ready to store. */
export function prepareMethods(methods: PaymentMethodInput[]) {
  const seen = new Set<string>()
  for (const method of methods) {
    if (seen.has(method.code)) invalid(`Two methods share the code ${method.code}`, "DUPLICATE_METHOD", { method: method.code })
    seen.add(method.code)
  }
  if (!seen.has("cod")) invalid("Cash on delivery cannot be removed", "COD_REQUIRED", {})
  return methods.map((method, index) => {
    const kind = method.code === "cod" ? ("cod" as const) : ("manual" as const)
    let merchantNumber: string | null = null
    if (kind === "manual" && method.merchantNumber) {
      const normalized = normalizePhone(method.merchantNumber)
      if (!normalized) invalid("Enter a valid mobile number, like 01712345678", "INVALID_MERCHANT_NUMBER", { method: method.code, field: "merchantNumber" })
      merchantNumber = nationalNumber(normalized)
    }
    if (kind === "cod" && (method.feeType !== "none" || method.merchantNumber || method.accountType)) {
      invalid("Cash on delivery has no number, account type or fee", "COD_FIELDS", { method: method.code })
    }
    const instructionsBn = kind === "manual" ? method.instructionsBn || null : null
    const instructionsEn = kind === "manual" ? method.instructionsEn || null : null
    const accountType = kind === "manual" ? method.accountType : null
    if (kind === "manual" && method.enabled && !(merchantNumber && accountType && instructionsBn && instructionsEn)) {
      invalid("An enabled method needs a number, an account type and instructions in Bangla and English", "METHOD_INCOMPLETE", { method: method.code })
    }
    let feeValue = 0
    if (method.feeType === "fixed") {
      if (Math.abs(method.feeValue * 100 - Math.round(method.feeValue * 100)) > 1e-6) invalid("A fixed fee has at most 2 decimals", "INVALID_FEE", { method: method.code, field: "feeValue" })
      feeValue = toPaisa(method.feeValue)
    } else if (method.feeType === "percent") {
      if (method.feeValue > 100 || Math.abs(method.feeValue * 100 - Math.round(method.feeValue * 100)) > 1e-6) {
        invalid("A percent fee is between 0 and 100 with at most 2 decimals", "INVALID_FEE", { method: method.code, field: "feeValue" })
      }
      feeValue = percentToBasisPoints(method.feeValue)
    }
    return {
      code: method.code,
      kind,
      nameBn: method.nameBn,
      nameEn: method.nameEn,
      merchantNumber,
      accountType,
      instructionsBn,
      instructionsEn,
      feeType: method.feeType,
      feeValue,
      enabled: method.enabled,
      sortOrder: index,
    }
  })
}

/**
 * Saves the whole list in one batch: upserts every method in list order and deletes the ones left out.
 * A method that has payments cannot be left out (409; disable it instead).
 */
export async function savePaymentMethods(db: Db, methods: PaymentMethodInput[]): Promise<BatchItem<"sqlite">[]> {
  const rows = prepareMethods(methods)
  const existing = await readPaymentMethods(db)
  const kept = new Set(rows.map((row) => row.code))
  const removed = existing.filter((method) => !kept.has(method.code))
  const inUse = removed.find((method) => method.paymentCount > 0)
  if (inUse) throw new ConflictError(`${inUse.nameEn} has payments and cannot be removed. Turn it off instead.`, "METHOD_IN_USE", { method: inUse.code })
  const now = nowIso()
  return [
    ...removed.map((method) => db.delete(paymentMethodSettings).where(eq(paymentMethodSettings.code, method.code))),
    ...rows.map((row) =>
      db
        .insert(paymentMethodSettings)
        .values({ ...row, updatedAt: now })
        .onConflictDoUpdate({
          target: paymentMethodSettings.code,
          // kind never changes: a code is cod or manual for life.
          set: {
            nameBn: row.nameBn,
            nameEn: row.nameEn,
            merchantNumber: row.merchantNumber,
            accountType: row.accountType,
            instructionsBn: row.instructionsBn,
            instructionsEn: row.instructionsEn,
            feeType: row.feeType,
            feeValue: row.feeValue,
            enabled: row.enabled,
            sortOrder: row.sortOrder,
            updatedAt: now,
          },
        }),
    ),
  ]
}
