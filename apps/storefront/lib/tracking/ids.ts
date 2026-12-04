export type TrafficSource = "direct" | "social" | "search" | "referral";

const VISITOR_KEY = "bg_visitor_id";
const SESSION_KEY = "bg_session_id";
const SESSION_TS_KEY = "bg_session_ts";
const SESSION_TTL_MS = 30 * 60 * 1000;
const ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

const SOCIAL_HOSTS = ["facebook.com", "fb.com", "instagram.com", "youtube.com", "youtu.be", "tiktok.com", "twitter.com", "x.com", "linkedin.com", "pinterest.com"];
const SEARCH_HOSTS = ["google.", "bing.com", "yahoo.com", "duckduckgo.com", "yandex.", "baidu.com"];

function randomHex(bytes: number): string {
  const buffer = new Uint8Array(bytes);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(buffer);
  } else {
    for (let i = 0; i < buffer.length; i++) buffer[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(buffer, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** `crypto.randomUUID` only exists on secure origins; a phone on the local network is not one. */
export function newEventId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const hex = randomHex(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
}

export function getVisitorId(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY);
    if (existing && ID_PATTERN.test(existing)) return existing;
    const next = `vis_${randomHex(12)}`;
    window.localStorage.setItem(VISITOR_KEY, next);
    return next;
  } catch {
    return `vis_${randomHex(12)}`;
  }
}

export function getSessionId(): string {
  try {
    const now = Date.now();
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    const ts = Number(window.sessionStorage.getItem(SESSION_TS_KEY) ?? "0");
    if (existing && ID_PATTERN.test(existing) && now - ts < SESSION_TTL_MS) {
      window.sessionStorage.setItem(SESSION_TS_KEY, String(now));
      return existing;
    }
    const next = `ses_${randomHex(12)}`;
    window.sessionStorage.setItem(SESSION_KEY, next);
    window.sessionStorage.setItem(SESSION_TS_KEY, String(now));
    return next;
  } catch {
    return `ses_${randomHex(12)}`;
  }
}

/** Where a visit came from, from `utm_*` or the referrer. Pure so it can be tested. */
export function classifySource(input: { search: string; referrer: string; hostname: string }): TrafficSource {
  try {
    const params = new URLSearchParams(input.search);
    const utmSource = (params.get("utm_source") ?? "").toLowerCase();
    const utmMedium = (params.get("utm_medium") ?? "").toLowerCase();
    const named = (hosts: string[]) => hosts.some((h) => utmSource.includes(h.split(".")[0] ?? ""));
    if (utmMedium === "social" || (utmSource && named(SOCIAL_HOSTS))) return "social";
    if (utmMedium === "cpc" || utmMedium === "organic" || (utmSource && named(SEARCH_HOSTS))) return "search";
    if (!input.referrer) return "direct";
    const host = new URL(input.referrer).hostname.toLowerCase();
    if (host === input.hostname.toLowerCase()) return "direct";
    if (SOCIAL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return "social";
    if (SEARCH_HOSTS.some((h) => host.includes(h))) return "search";
    return "referral";
  } catch {
    return "direct";
  }
}
