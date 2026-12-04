/** What the browser tells the API about the visitor and the page. The API is another origin, so it cannot read these cookies itself. */
export interface AdContext {
  pageUrl: string;
  referrer?: string;
  userAgent: string;
  fbp?: string;
  fbc?: string;
  ttp?: string;
  ttclid?: string;
  gaClientId?: string;
  consent: boolean;
}

export function readCookie(cookieString: string, name: string): string | undefined {
  for (const part of cookieString.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=") || undefined;
  }
  return undefined;
}

/** `GA1.1.123456.789012` to the `123456.789012` client id Measurement Protocol expects. */
export function gaClientIdFrom(cookieValue: string | undefined): string | undefined {
  const parts = cookieValue?.split(".");
  return parts && parts.length >= 4 ? `${parts[2]}.${parts[3]}` : undefined;
}

/** Meta's click id cookie, built from `?fbclid=` when the pixel has not written `_fbc` yet. */
export function fbcFrom(cookieValue: string | undefined, fbclid: string | null, nowMs: number): string | undefined {
  if (cookieValue) return cookieValue;
  return fbclid ? `fb.1.${nowMs}.${fbclid}` : undefined;
}

/**
 * Identifiers of the third-party trackers are only read after consent: without it the API gets the page and
 * the answer "no consent", nothing that identifies the visitor to an ad platform.
 */
export function readAdContext(consent: boolean): AdContext {
  const context: AdContext = { pageUrl: window.location.href, userAgent: navigator.userAgent, consent };
  if (document.referrer) context.referrer = document.referrer;
  if (!consent) return context;
  const cookies = document.cookie;
  const query = new URLSearchParams(window.location.search);
  const fbp = readCookie(cookies, "_fbp");
  const fbc = fbcFrom(readCookie(cookies, "_fbc"), query.get("fbclid"), Date.now());
  const ttp = readCookie(cookies, "_ttp");
  const ttclid = query.get("ttclid") ?? undefined;
  const gaClientId = gaClientIdFrom(readCookie(cookies, "_ga"));
  if (fbp) context.fbp = fbp;
  if (fbc) context.fbc = fbc;
  if (ttp) context.ttp = ttp;
  if (ttclid) context.ttclid = ttclid;
  if (gaClientId) context.gaClientId = gaClientId;
  return context;
}
