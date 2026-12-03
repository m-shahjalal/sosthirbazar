"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { IconArrowLeft, IconDeviceMobile, IconLock } from "@tabler/icons-react";
import { accountApi, AccountError, loginErrorText } from "@/lib/account-api";
import { useAccount } from "@/lib/account-context";
import { useStoreSettings } from "@/lib/store-settings";
import { fill, useStoreText } from "@/lib/text";
import { Header } from "./Header";

const bengaliDigits = "০১২৩৪৫৬৭৮৯";
const toAscii = (value: string) => value.replace(/[০-৯]/g, (digit) => String(bengaliDigits.indexOf(digit)));

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-base focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/15";

/** Only a path on this site is a valid place to go after signing in. */
const safeNext = (value: string | null) => (value && /^\/(?!\/)/.test(value) ? value : "/account");

export function LoginClient() {
  const router = useRouter();
  const params = useSearchParams();
  const { customerLogin } = useStoreSettings();
  const { customer, setCustomer } = useAccount();
  const { lang, s } = useStoreText();
  const t = s.login;

  const [step, setStep] = React.useState<"phone" | "code">("phone");
  const [phone, setPhone] = React.useState("");
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [wait, setWait] = React.useState(0);
  const codeRef = React.useRef<HTMLInputElement>(null);
  const next = safeNext(params.get("next"));

  // Already signed in: nothing to do here.
  React.useEffect(() => {
    if (customer) router.replace(next);
  }, [customer, next, router]);

  React.useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  React.useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  const send = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await accountApi.sendCode(phone, lang);
      setStep("code");
      setCode("");
      setWait(result.resendInSeconds);
    } catch (e) {
      setError(loginErrorText(e, t, lang));
      // A code is already on its way (cooldown): go on to the code step.
      if (e instanceof AccountError && e.code === "OTP_COOLDOWN") {
        setStep("code");
        setWait(e.retryAfter ?? 60);
      }
    } finally {
      setBusy(false);
    }
  };

  const verify = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const digits = toAscii(code).replace(/\D/g, "");
    if (digits.length !== 6) {
      setError(t.errors.invalidCode);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const me = await accountApi.verify(phone, digits);
      setCustomer(me);
      router.replace(next);
    } catch (e) {
      setError(loginErrorText(e, t, lang));
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8faf9]">
      <Header showSearch={false} />
      <main className="mx-auto max-w-md px-4 py-8 sm:py-14">
        <Link href="/" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700">
          <IconArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {t.backToShop}
        </Link>
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8">
          {!customerLogin ? (
            <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
              {t.disabled}
            </div>
          ) : step === "phone" ? (
            <form onSubmit={send} noValidate className="space-y-5">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                  <IconDeviceMobile className="h-6 w-6" />
                </span>
                <div>
                  <h1 className="text-xl font-bold text-slate-900">{t.title}</h1>
                  <p className="text-sm text-slate-500">{t.subtitle}</p>
                </div>
              </div>
              <div>
                <label htmlFor="login-phone" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {t.phone}
                </label>
                <input
                  id="login-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  autoFocus
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t.phonePlaceholder}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? "login-error" : undefined}
                  className={inputClass}
                />
              </div>
              {error ? (
                <p id="login-error" role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
                  {error}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={busy || phone.trim().length < 5}
                className="w-full rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? t.sending : t.sendCode}
              </button>
              <p className="text-xs leading-relaxed text-slate-500">{t.guestNote}</p>
            </form>
          ) : (
            <form onSubmit={verify} noValidate className="space-y-5">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                  <IconLock className="h-6 w-6" />
                </span>
                <div>
                  <h1 className="text-xl font-bold text-slate-900">{t.codeTitle}</h1>
                  <p className="text-sm text-slate-500">{fill(t.codeSent, { phone })}</p>
                </div>
              </div>
              <div>
                <label htmlFor="login-code" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {t.code}
                </label>
                <input
                  id="login-code"
                  ref={codeRef}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={12}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? "login-error" : undefined}
                  className={`${inputClass} text-center text-2xl font-semibold tracking-[0.4em] tabular-nums`}
                />
              </div>
              {error ? (
                <p id="login-error" role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
                  {error}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={busy || toAscii(code).replace(/\D/g, "").length < 6}
                className="w-full rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? t.verifying : t.verify}
              </button>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <button
                  type="button"
                  onClick={() => void send()}
                  disabled={busy || wait > 0}
                  className="font-semibold text-emerald-700 hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
                >
                  {wait > 0 ? fill(t.resendIn, { seconds: wait.toLocaleString(lang === "bn" ? "bn-BD" : "en-US") }) : t.resend}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep("phone");
                    setError(null);
                    setCode("");
                  }}
                  className="font-semibold text-slate-600 hover:text-slate-900 hover:underline"
                >
                  {t.changePhone}
                </button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
