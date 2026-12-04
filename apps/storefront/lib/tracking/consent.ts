import type { ConsentChoice, TrackingConfig } from "./types";

export const CONSENT_COOKIE = "bg_consent";
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

export function parseConsent(raw: string | null | undefined): ConsentChoice | null {
  return raw === "granted" || raw === "denied" ? raw : null;
}

/** Whether third-party trackers may run: always when the store does not ask, otherwise only after the visitor agreed. */
export function consentGiven(config: Pick<TrackingConfig, "requireConsent">, choice: ConsentChoice | null): boolean {
  return !config.requireConsent || choice === "granted";
}

/** The visitor should be asked when the store requires it, there is something to consent to and no choice is saved. */
export function shouldAskConsent(config: TrackingConfig, choice: ConsentChoice | null, hasTrackers: boolean): boolean {
  return config.requireConsent && hasTrackers && choice === null;
}

/** Google consent mode v2 signals for a decision. */
export function googleConsentSignals(granted: boolean) {
  const value = granted ? "granted" : "denied";
  return { ad_storage: value, analytics_storage: value, ad_user_data: value, ad_personalization: value } as const;
}

export function readConsentCookie(cookieString: string): ConsentChoice | null {
  const match = cookieString.match(new RegExp(`(?:^|; )${CONSENT_COOKIE}=([^;]*)`));
  return parseConsent(match?.[1]);
}

export function consentCookie(choice: ConsentChoice): string {
  return `${CONSENT_COOKIE}=${choice}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`;
}
