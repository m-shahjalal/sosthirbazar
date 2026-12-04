import { normalizePhone } from "../../../../lib/phone"

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")
}

/**
 * Meta and TikTok want a phone as digits with the country code and no `+` or leading zeros, for example 8801712345678.
 * Local forms (017...), Bangla digits and separators all end up as that. Returns null for a number that is not valid.
 */
export function phoneForHashing(raw: string | undefined | null): string | null {
  const e164 = raw ? normalizePhone(raw) : null
  return e164 ? e164.slice(1) : null
}

/** The first and last word of a name, lower case, as Meta expects them before hashing. */
export function nameParts(name: string | undefined | null): { first: string | null; last: string | null } {
  const words = (name ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean)
  return { first: words[0] ?? null, last: words.length > 1 ? (words.at(-1) ?? null) : null }
}

export interface RawIdentity {
  phone?: string | undefined
  name?: string | undefined
  email?: string | undefined
  /** A stable id of the person: the customer id, or the phone number when there is none. */
  externalId?: string | undefined
}

export interface HashedIdentity {
  phone?: string
  email?: string
  firstName?: string
  lastName?: string
  externalId?: string
}

export async function hashIdentity(raw: RawIdentity): Promise<HashedIdentity> {
  const out: HashedIdentity = {}
  const phone = phoneForHashing(raw.phone)
  if (phone) out.phone = await sha256Hex(phone)
  const email = raw.email?.trim().toLowerCase()
  if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) out.email = await sha256Hex(email)
  const { first, last } = nameParts(raw.name)
  if (first) out.firstName = await sha256Hex(first)
  if (last) out.lastName = await sha256Hex(last)
  const externalId = raw.externalId?.trim()
  if (externalId) out.externalId = await sha256Hex(externalId)
  return out
}
