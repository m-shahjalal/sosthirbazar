import type { Locale } from "@sosthirbazar/i18n";
import { getApiBaseUrl, type OrderDetailResponse } from "@/lib/storefront-api";
import { fill } from "@/lib/text-utils";

export interface AccountCustomer {
  id: string;
  name: string;
  phone: string;
  email: string | null;
}

export interface AccountOrderRow {
  orderNumber: string;
  orderStatus: string;
  paymentStatus: string;
  totalAmount: number;
  placedAt: string;
  itemCount: number;
}

export interface AccountOrderList {
  rows: AccountOrderRow[];
  total: number;
  all: number;
  facets: { status?: Record<string, number> };
}

export interface AccountAddress {
  id: string;
  label: string;
  addressLine1: string;
  addressLine2: string | null;
  postalCode: string | null;
  isDefault: boolean;
  zoneId: string;
  zoneName: string;
  city: string;
}

/** A refused request: the HTTP status, the API's error code and the numbers the message needs. */
export class AccountError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    readonly retryAfter: number | undefined,
    readonly attemptsLeft: number | undefined,
    message: string
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      credentials: "include",
      cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new AccountError(0, "NETWORK", undefined, undefined, "network");
  }
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
    retryAfter?: number;
    attemptsLeft?: number;
  };
  if (!res.ok) {
    const header = Number(res.headers.get("Retry-After"));
    throw new AccountError(
      res.status,
      data.code,
      data.retryAfter ?? (Number.isFinite(header) && header > 0 ? header : undefined),
      data.attemptsLeft,
      data.error ?? res.statusText
    );
  }
  return data as T;
}

export const accountApi = {
  me: () => request<{ customer: AccountCustomer | null }>("GET", "/account/session").then((r) => r.customer),
  sendCode: (phone: string, lang: Locale) =>
    request<{ sent: true; expiresInSeconds: number; resendInSeconds: number }>("POST", "/account/otp/send", { phone, lang }),
  verify: (phone: string, code: string) =>
    request<{ customer: AccountCustomer }>("POST", "/account/otp/verify", { phone, code }).then((r) => r.customer),
  logout: () => request<{ ok: true }>("POST", "/account/logout"),
  rename: (name: string) =>
    request<{ customer: AccountCustomer }>("PATCH", "/account/me", { name }).then((r) => r.customer),
  orders: (page: number, status: string) =>
    request<AccountOrderList>(
      "GET",
      `/account/orders?page=${page}&pageSize=10${status ? `&status=${encodeURIComponent(status)}` : ""}`
    ),
  order: (orderNumber: string) =>
    request<OrderDetailResponse>("GET", `/account/orders/${encodeURIComponent(orderNumber)}`),
  addresses: () =>
    request<{ addresses: AccountAddress[] }>("GET", "/account/addresses").then((r) => r.addresses),
};

type LoginText = { errors: Record<string, string> };

/** The sentence for a refused sign in request, in the shop language. */
export function loginErrorText(error: unknown, text: LoginText, lang: Locale = "bn"): string {
  const e = text.errors;
  const n = (value: number) => value.toLocaleString(lang === "bn" ? "bn-BD" : "en-US");
  if (!(error instanceof AccountError)) return e.generic;
  const wait = error.retryAfter ?? 60;
  switch (error.code) {
    case "BAD_REQUEST":
      return e.invalidPhone;
    case "OTP_INVALID":
      return error.attemptsLeft === undefined || error.attemptsLeft === null
        ? e.invalidCode
        : fill(e.wrong, { count: n(error.attemptsLeft) });
    case "OTP_EXPIRED":
      return e.expired;
    case "OTP_LOCKED":
      return fill(e.locked, { minutes: n(Math.max(1, Math.ceil(wait / 60))) });
    case "OTP_COOLDOWN":
      return fill(e.cooldown, { seconds: n(wait) });
    case "RATE_LIMITED":
      return e.rateLimited;
    case "FORBIDDEN":
      return e.blocked;
    case "SMS_FAILED":
      return e.smsFailed;
    default:
      return e.generic;
  }
}
