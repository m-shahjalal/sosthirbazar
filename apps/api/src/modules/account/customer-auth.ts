import { and, eq, gt, isNull, lte, or, sql } from "drizzle-orm"

import type { Db } from "../../database/client"
import { customerOtpChallenges, customers, customerSessions, OTP_MAX_ATTEMPTS } from "../../database/schema"
import { createSmsProvider, SmsDeliveryError } from "../../services/sms"
import { AppError, BadRequestError } from "../../lib/app-errors"
import { hit, limits } from "../../lib/rate-limit"
import { bypassesLimits, clientId } from "../../middleware/rate-limit"
import { readStoreProfile } from "../admin/settings/store"
import { nowIso } from "../../lib/time"
import type { Bindings } from "../../lib/types"

/**
 * Customer sign in with an SMS code (spec 005). Everything here is separate from the Better Auth admin: own tables,
 * own cookie. The code is 6 digits, valid 5 minutes, 5 tries, then the phone is locked for 15 minutes. Only an HMAC
 * of the code and a SHA-256 of the session token are stored; nothing here ever logs a code (the development
 * `console` SMS provider prints the message it is asked to send, and refuses to run outside development).
 */
export const otpPolicy = {
  digits: 6,
  ttlSeconds: 300,
  resendSeconds: 60,
  lockSeconds: 900,
  maxAttempts: OTP_MAX_ATTEMPTS,
  failedSendRetrySeconds: 30,
  sessionSeconds: 30 * 24 * 3600,
} as const

export const CUSTOMER_COOKIE = "bagdad_customer"

const bengaliDigits = "০১২৩৪৫৬৭৮৯"

const toHex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("")

export async function sha256Hex(text: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))
}

/** A uniformly random code of `otpPolicy.digits` digits (rejection sampling, no modulo bias). */
export function generateCode(): string {
  const range = 10 ** otpPolicy.digits
  const limit = Math.floor(0x1_0000_0000 / range) * range
  const buffer = new Uint32Array(1)
  do crypto.getRandomValues(buffer)
  while ((buffer[0] as number) >= limit)
  return String((buffer[0] as number) % range).padStart(otpPolicy.digits, "0")
}

/** The six digits the customer typed (Bangla digits and spaces accepted), or null. */
export function normalizeCode(input: string): string | null {
  const ascii = input.replace(/[০-৯]/g, (digit) => String(bengaliDigits.indexOf(digit))).replace(/[\s-]/g, "")
  return /^\d{6}$/.test(ascii) ? ascii : null
}

export async function hashCode(secret: string, phone: string, code: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  return toHex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`otp:${phone}:${code}`)))
}

/** Constant time comparison of two equally long hex strings. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

const secondsUntil = (iso: string, nowMs: number) => Math.max(1, Math.ceil((new Date(iso).getTime() - nowMs) / 1000))
const iso = (ms: number) => new Date(ms).toISOString()

async function limited(env: Bindings, headers: Headers, db: Db, bucket: string, limit: { max: number; windowSeconds: number }) {
  if (bypassesLimits(env, headers)) return
  const result = await hit(db, { bucket, ...limit })
  if (!result.allowed) throw new AppError("Too many requests. Please wait and try again.", 429, "RATE_LIMITED", { retryAfter: result.retryAfter })
}

const locked = (retryAfter: number) => new AppError("Too many wrong codes. Try again later.", 429, "OTP_LOCKED", { retryAfter })

function messageText(lang: "bn" | "en", store: string, code: string): string {
  const minutes = otpPolicy.ttlSeconds / 60
  return lang === "en"
    ? `${store}: your login code is ${code}. Valid for ${minutes} minutes. Do not share it.`
    : `${store}: আপনার লগইন কোড ${code}। ${minutes.toLocaleString("bn-BD")} মিনিট পর্যন্ত বৈধ। কাউকে জানাবেন না।`
}

/**
 * Sends a code. Limits: per client and per phone (counters), a resend cooldown, and the lock after too many wrong
 * codes. The replacement of the live challenge is one guarded upsert, so two parallel sends send one SMS.
 */
export async function sendOtp(env: Bindings, db: Db, headers: Headers, phone: string, lang: "bn" | "en"): Promise<{ expiresInSeconds: number; resendInSeconds: number }> {
  const provider = createSmsProvider(env)
  await limited(env, headers, db, `otp-send:ip:${clientId(headers)}`, limits.otpSendClient)

  const customer = await db.select({ status: customers.status }).from(customers).where(eq(customers.phone, phone)).get()
  if (customer?.status === "blocked") throw new AppError("This phone number cannot sign in", 403, "FORBIDDEN")

  const now = Date.now()
  const live = await db.select().from(customerOtpChallenges).where(eq(customerOtpChallenges.phone, phone)).get()
  if (live?.lockedUntil && live.lockedUntil > iso(now)) throw locked(secondsUntil(live.lockedUntil, now))
  const cooldown = live ? new Date(live.sentAt).getTime() + otpPolicy.resendSeconds * 1000 : 0
  if (cooldown > now) throw new AppError("A code was just sent. Wait before asking for another.", 429, "OTP_COOLDOWN", { retryAfter: Math.ceil((cooldown - now) / 1000) })

  // Counted after the cooldown and lock checks, so pressing "resend" too early does not use up the phone's quota.
  await limited(env, headers, db, `otp-send:phone:${phone}`, limits.otpSendPhone)

  const code = generateCode()
  const codeHash = await hashCode(env.BETTER_AUTH_SECRET, phone, code)
  const sentAt = iso(now)
  const fresh = {
    phone,
    codeHash,
    expiresAt: iso(now + otpPolicy.ttlSeconds * 1000),
    attempts: 0,
    lockedUntil: null,
    sentAt,
  }
  const written = await db
    .insert(customerOtpChallenges)
    .values(fresh)
    .onConflictDoUpdate({
      target: customerOtpChallenges.phone,
      set: { codeHash: fresh.codeHash, expiresAt: fresh.expiresAt, attempts: 0, lockedUntil: null, sentAt },
      setWhere: and(or(isNull(customerOtpChallenges.lockedUntil), lte(customerOtpChallenges.lockedUntil, sentAt)), lte(customerOtpChallenges.sentAt, iso(now - otpPolicy.resendSeconds * 1000))),
    })
    .returning({ phone: customerOtpChallenges.phone })
    .get()
  if (!written) throw new AppError("A code was just sent. Wait before asking for another.", 429, "OTP_COOLDOWN", { retryAfter: otpPolicy.resendSeconds })

  try {
    const store = (await readStoreProfile(db)).storeName || (lang === "bn" ? "স্বস্তির বাজার" : "Sosthir Bazar")
    await provider.send({ to: phone, text: messageText(lang, store, code) })
  } catch (error) {
    // Nothing reached the customer: forget the code so a retry is possible after a short pause.
    await db.delete(customerOtpChallenges).where(and(eq(customerOtpChallenges.phone, phone), eq(customerOtpChallenges.codeHash, codeHash)))
    if (!(error instanceof SmsDeliveryError)) console.error(JSON.stringify({ level: "error", msg: "sms provider failed", error: String(error) }))
    throw new AppError("The SMS could not be sent. Try again shortly.", 502, "SMS_FAILED", { retryAfter: otpPolicy.failedSendRetrySeconds })
  }
  return { expiresInSeconds: otpPolicy.ttlSeconds, resendInSeconds: otpPolicy.resendSeconds }
}

export interface CustomerIdentity {
  id: string
  name: string
  phone: string
  email: string | null
}

const identityColumns = { id: customers.id, name: customers.name, phone: customers.phone, email: customers.email }

/**
 * Checks a code. Each try is counted by one guarded UPDATE (so parallel guesses cannot exceed the attempt limit) and
 * a right code is consumed by one guarded DELETE (so of any number of parallel correct requests exactly one gets in).
 * On success the customer row is created if the phone is new, `account_created_at` is set once, and a session is made.
 */
export async function verifyOtp(env: Bindings, db: Db, headers: Headers, phone: string, rawCode: string): Promise<{ customer: CustomerIdentity; token: string; expiresAt: string }> {
  await limited(env, headers, db, `otp-verify:ip:${clientId(headers)}`, limits.otpVerifyClient)
  const code = normalizeCode(rawCode)
  if (!code) throw new BadRequestError("Enter the 6 digit code", "OTP_INVALID", { attemptsLeft: null })

  const now = Date.now()
  const stamp = iso(now)
  const challenges = customerOtpChallenges
  const counted = await db
    .update(challenges)
    .set({ attempts: sql`${challenges.attempts} + 1` })
    .where(
      and(
        eq(challenges.phone, phone),
        gt(challenges.expiresAt, stamp),
        sql`${challenges.attempts} < ${otpPolicy.maxAttempts}`,
        or(isNull(challenges.lockedUntil), lte(challenges.lockedUntil, stamp)),
      ),
    )
    .returning({ codeHash: challenges.codeHash, attempts: challenges.attempts })
    .get()

  if (!counted) {
    const row = await db.select().from(challenges).where(eq(challenges.phone, phone)).get()
    if (row?.lockedUntil && row.lockedUntil > stamp) throw locked(secondsUntil(row.lockedUntil, now))
    if (row && row.attempts >= otpPolicy.maxAttempts) {
      const until = iso(now + otpPolicy.lockSeconds * 1000)
      await db.update(challenges).set({ lockedUntil: until }).where(and(eq(challenges.phone, phone), isNull(challenges.lockedUntil)))
      throw locked(otpPolicy.lockSeconds)
    }
    throw new BadRequestError("The code expired or was never sent. Ask for a new one.", "OTP_EXPIRED")
  }

  const expected = await hashCode(env.BETTER_AUTH_SECRET, phone, code)
  if (!safeEqual(expected, counted.codeHash)) {
    const left = otpPolicy.maxAttempts - counted.attempts
    if (left <= 0) {
      await db.update(challenges).set({ lockedUntil: iso(now + otpPolicy.lockSeconds * 1000) }).where(and(eq(challenges.phone, phone), isNull(challenges.lockedUntil)))
      throw locked(otpPolicy.lockSeconds)
    }
    throw new BadRequestError("That code is not right.", "OTP_INVALID", { attemptsLeft: left })
  }

  // Right code: whoever deletes the row first wins; a parallel copy of the same request finds nothing.
  const consumed = await db.delete(challenges).where(and(eq(challenges.phone, phone), eq(challenges.codeHash, counted.codeHash))).returning({ phone: challenges.phone }).get()
  if (!consumed) throw new BadRequestError("That code was already used.", "OTP_INVALID", { attemptsLeft: 0 })

  const existing = await db.select({ status: customers.status }).from(customers).where(eq(customers.phone, phone)).get()
  if (existing?.status === "blocked") throw new AppError("This phone number cannot sign in", 403, "FORBIDDEN")

  const session = await newSession()
  await db.batch([
    db
      .insert(customers)
      .values({ id: crypto.randomUUID(), name: phone.replace(/^\+880/, "0"), phone, accountCreatedAt: stamp })
      .onConflictDoUpdate({ target: customers.phone, set: { accountCreatedAt: sql`coalesce(${customers.accountCreatedAt}, ${stamp})` } }),
    db.insert(customerSessions).values({ ...session.values, customerId: sql`(select id from customers where phone = ${phone})` }),
  ])
  const customer = await db.select(identityColumns).from(customers).where(eq(customers.phone, phone)).get()
  if (!customer) throw new AppError("Sign in failed", 500)
  return { customer, token: session.token, expiresAt: session.values.expiresAt }
}

async function newSession() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
  return {
    token,
    values: {
      id: crypto.randomUUID(),
      tokenHash: await sha256Hex(token),
      expiresAt: iso(Date.now() + otpPolicy.sessionSeconds * 1000),
    },
  }
}

/** The signed-in customer for a cookie token, or null (unknown, expired, or the customer is blocked). */
export async function readCustomerSession(db: Db, token: string | undefined): Promise<CustomerIdentity | null> {
  if (!token || token.length > 64) return null
  const row = await db
    .select(identityColumns)
    .from(customerSessions)
    .innerJoin(customers, eq(customers.id, customerSessions.customerId))
    .where(and(eq(customerSessions.tokenHash, await sha256Hex(token)), gt(customerSessions.expiresAt, nowIso()), eq(customers.status, "active")))
    .get()
  return row ?? null
}

export async function destroyCustomerSession(db: Db, token: string | undefined): Promise<void> {
  if (!token || token.length > 64) return
  await db.delete(customerSessions).where(eq(customerSessions.tokenHash, await sha256Hex(token)))
}

/** Sessions and codes that can no longer be used (scheduled handler). */
export async function purgeCustomerAuth(db: Db, nowMs: number = Date.now()) {
  const stamp = iso(nowMs)
  await db.delete(customerSessions).where(lte(customerSessions.expiresAt, stamp))
  await db.delete(customerOtpChallenges).where(and(lte(customerOtpChallenges.expiresAt, stamp), or(isNull(customerOtpChallenges.lockedUntil), lte(customerOtpChallenges.lockedUntil, stamp))))
}
