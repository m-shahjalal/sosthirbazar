import { z } from "@hono/zod-openapi"

/**
 * The database stores money as integer paisa (1 taka = 100 paisa); the HTTP API speaks taka as plain
 * decimal numbers. Convert only at the API boundary and do every sum in paisa.
 */

/** The store sells in one currency only (BDT); there is no currency column anywhere. */
export const CURRENCY = "BDT"

export const toPaisa = (taka: number): number => Math.round(taka * 100)
export const fromPaisa = (paisa: number): number => paisa / 100

export function toPaisaOrNull(taka: number | null | undefined): number | null {
  return taka === null || taka === undefined ? null : toPaisa(taka)
}

export function fromPaisaOrNull(paisa: number | null | undefined): number | null {
  return paisa === null || paisa === undefined ? null : fromPaisa(paisa)
}

/** A request amount in taka: finite, not negative, at most two decimals. */
export const takaAmount = z
  .number()
  .min(0)
  .max(100_000_000)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, "At most 2 decimal places")

/** Like takaAmount but greater than zero. */
export const takaPositive = takaAmount.refine((value) => value > 0, "Must be greater than 0")
