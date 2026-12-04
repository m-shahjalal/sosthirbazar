import type { D1Database } from "@cloudflare/workers-types"


export const MAX_ORDER_ATTEMPTS = 5

export interface PlaceOrderInput {
  customerName: string
  customerPhone: string
  discountCode?: string | undefined
  deliveryZoneId: string
  deliveryAddress: string
  notes?: string | undefined
  payment?: { method: string; senderNumber?: string | undefined; transactionId?: string | undefined } | undefined
  items: { variantId: string; quantity: number }[]
}

export interface PlaceOrderContext {
  d1: D1Database
  channel: "storefront" | "phone"
  /** The signed-in staff member for a phone order; the first order event carries it. */
  actorUserId: string | null
  idempotencyKey: string
  /** Called for a request that is going to create an order (not for a replay), with the normalised phone. Throws to refuse. */
  beforePlace?: (phone: string) => Promise<void>
}

/** Paisa, as the database holds them. The routes convert to taka. */
export interface PlacedOrder {
  id: string
  orderNumber: string
  subtotalAmount: number
  deliveryFee: number
  discountAmount: number
  paymentFee: number
  totalAmount: number
  payment: { method: string; status: "pending" }
}
