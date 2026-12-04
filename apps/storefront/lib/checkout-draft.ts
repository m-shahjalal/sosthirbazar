/** What the customer typed at checkout, kept for the tab so a trip to the bKash or Nagad app does not lose it. */
export interface CheckoutDraft {
  name: string;
  phone: string;
  zoneId: string;
  address: string;
  landmark: string;
  notes: string;
  methodCode: string;
  senderNumber: string;
  transactionId: string;
}

const KEY = "storefront-checkout-draft-v1";
const FIELDS: (keyof CheckoutDraft)[] = ["name", "phone", "zoneId", "address", "landmark", "notes", "methodCode", "senderNumber", "transactionId"];

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStore(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** The saved draft with only known string fields, or null. */
export function loadDraft(store: Store | null = defaultStore()): Partial<CheckoutDraft> | null {
  try {
    const raw = store?.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Record<string, unknown>;
    const draft: Partial<CheckoutDraft> = {};
    for (const field of FIELDS) if (typeof data[field] === "string") draft[field] = data[field] as string;
    return draft;
  } catch {
    return null;
  }
}

export function saveDraft(draft: CheckoutDraft, store: Store | null = defaultStore()) {
  try {
    store?.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Storage can be full or blocked; the form still works.
  }
}

export function clearDraft(store: Store | null = defaultStore()) {
  try {
    store?.removeItem(KEY);
  } catch {
    // nothing to clear
  }
}
