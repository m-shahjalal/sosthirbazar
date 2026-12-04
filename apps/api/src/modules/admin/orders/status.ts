import type { OrderPaymentStatus, OrderStatus } from "../../../database/schema"

/**
 * The one order state machine. Every status change goes through `allowedTransitions`; there is no
 * way back (stock is returned when an order closes and is never re-reserved).
 */
const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["out_for_delivery", "cancelled"],
  // A failed delivery is a cancellation: the stock goes back through the ledger.
  out_for_delivery: ["delivered", "cancelled"],
  delivered: ["refunded"],
  // Only a paid order has money to give back; otherwise cancelled is terminal (see below).
  cancelled: ["refunded"],
  refunded: [],
}

/**
 * What an order can move to. An order whose manual payment is still unverified (`awaitingPayment`) or has
 * failed cannot be confirmed: the admin marks the payment paid, or switches the order to cash on delivery, or
 * cancels it. For the unverified case the database backs this up with the trigger
 * `order_events_confirm_requires_payment`.
 */
export function allowedTransitions(status: OrderStatus, paymentStatus: OrderPaymentStatus, awaitingPayment = false): OrderStatus[] {
  if (status === "cancelled" && paymentStatus !== "paid") return []
  return TRANSITIONS[status].filter((next) => !((awaitingPayment || paymentStatus === "failed") && next === "confirmed"))
}

/** Moving to this status from `from` returns the order's stock (once: only open orders restock). */
export function restocks(from: OrderStatus, to: OrderStatus): boolean {
  return to === "cancelled" || (to === "refunded" && from === "delivered")
}
