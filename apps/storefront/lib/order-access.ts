/**
 * An order is shown to whoever knows its phone number. After checkout (or a successful track lookup) the phone is kept in
 * this tab, scoped to that order number, so it never travels in the URL. A shared link has no entry and asks for the phone.
 */
export interface OrderAccess {
  phone: string;
  /** The delivery estimate of the chosen zone, for the confirmation page. */
  etaMinutes?: number;
}

const keyOf = (orderNumber: string) => `storefront-order-access:${orderNumber.toUpperCase()}`;

type Store = Pick<Storage, "getItem" | "setItem">;

function defaultStore(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function saveOrderAccess(orderNumber: string, access: OrderAccess, store: Store | null = defaultStore()) {
  try {
    store?.setItem(keyOf(orderNumber), JSON.stringify(access));
  } catch {
    // Without storage the confirmation page asks for the phone.
  }
}

export function readOrderAccess(orderNumber: string, store: Store | null = defaultStore()): OrderAccess | null {
  try {
    const raw = store?.getItem(keyOf(orderNumber));
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<OrderAccess>;
    if (typeof data.phone !== "string" || !data.phone) return null;
    return { phone: data.phone, ...(typeof data.etaMinutes === "number" ? { etaMinutes: data.etaMinutes } : {}) };
  } catch {
    return null;
  }
}
