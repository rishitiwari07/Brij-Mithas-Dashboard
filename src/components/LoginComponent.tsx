"use client";

import { useState, useEffect, useCallback } from "react";
import {
  requestMobileLoginAction,
  verifyMobileLoginAction,
  type MobileLoginSendResult,
  type MobileLoginVerifyResult,
} from "@/app/login/actions";
import { ArrowRight, KeyRound, Phone, ShieldCheck } from "lucide-react";
import { TurnstileWidget } from "@/components/TurnstileWidget";

const RESEND_LIMIT = 3;
const RESEND_COOLDOWN = 60;

// Public Cloudflare Turnstile site key (safe for the client bundle). The
// matching secret stays server-side (see lib/security/turnstile.ts). When
// unset the widget is not rendered and the server gate fails closed.
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const TURNSTILE_ENABLED = TURNSTILE_SITE_KEY.trim().length > 0;

// Same scene tokens as the super-admin login (products/super-admin/lib/hero.ts).
const HERO_BG = "#3b176d";
const HERO_IMAGE = "url('/Bearded%20Chef%20Tossing%20Colorful%20Wok%20Vegetables.avif')";
const HERO_SCRIM =
  "linear-gradient(90deg, rgba(24,10,60,0) 0%, rgba(24,10,60,0.14) 45%, rgba(24,10,60,0.42) 100%)";

const inputClass =
  "h-11 w-full rounded-xl border border-line bg-[#fafafd] px-3.5 pl-10 text-sm text-ink placeholder:text-muted-2 transition-all duration-150 outline-none focus:border-[#6d28d9]/40 focus:ring-4 focus:ring-[#6d28d9]/10";

const btnClass =
  "inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#6d28d9] px-4 text-sm font-semibold text-white shadow-[0_6px_16px_-8px_rgba(109,40,217,0.7)] transition-all duration-150 outline-none hover:bg-[#5b21b6] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50";

export default function LoginComponent({
  initialError = "",
}: {
  /** Set by the routes that bounced the user here (e.g. not on the staff list). */
  initialError?: string;
}) {
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"enter" | "verify">("enter");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState("");
  const [resendCount, setResendCount] = useState(0);
  const [cooldown, setCooldown] = useState(0);
  const [resendSuccess, setResendSuccess] = useState(false);
  // The server-side challenge the code belongs to; verification needs it.
  const [challengeId, setChallengeId] = useState<string | null>(null);
  // Turnstile token for the CURRENT step. The `key` remounts the widget so a
  // spent (single-use) token is never replayed.
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileKey, setTurnstileKey] = useState(0);

  const isMobile = (val: string) => /^[6-9]\d{9}$/.test(val.replace(/\s/g, ""));

  const resetTurnstile = useCallback(() => {
    setTurnstileToken(null);
    setTurnstileKey((k) => k + 1);
  }, []);

  const formatted = (() => {
    const d = phone.replace(/\D/g, "");
    return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : `+91 ${d}`;
  })();

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  // Request a code: format check here, everything that costs anything
  // (Turnstile, member lookup, challenge, SMS) happens in the server action.
  const sendOTP = useCallback(async (): Promise<MobileLoginSendResult> => {
    setLoading(true);
    setError("");
    const mobile = phone.replace(/\s/g, "");

    if (!isMobile(mobile)) {
      setError("Please enter a valid 10-digit mobile number.");
      setLoading(false);
      return { error: "invalid" };
    }

    let res: MobileLoginSendResult;
    try {
      res = await requestMobileLoginAction(mobile, turnstileToken ?? "");
    } catch {
      res = { error: "Unable to send OTP. Please try again.", reason: "server" };
    }
    // The token was consumed by Siteverify either way — never reuse it.
    resetTurnstile();
    setLoading(false);

    if (!res.ok) {
      setError(res.error || "Unable to send OTP. Please try again.");
      if (res.retryAfter) setCooldown(res.retryAfter);
      return res;
    }
    setChallengeId(res.challengeId ?? null);
    return res;
  }, [phone, turnstileToken, resetTurnstile]);

  const back = () => {
    setStep("enter");
    setOtp("");
    setError("");
    setNotice("");
    setResendCount(0);
    setCooldown(0);
    setChallengeId(null);
    resetTurnstile();
  };

  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await sendOTP();
    if (res.ok) {
      setStep("verify");
      setNotice(
        res.deliveryDisabled
          ? "Verification delivery is disabled in the current test environment."
          : `We sent a sign-in code to ${formatted}.`,
      );
      setCooldown(RESEND_COOLDOWN);
      setResendCount(1);
    }
  };

  const handleResendOTP = async () => {
    if (cooldown > 0 || resendCount >= RESEND_LIMIT) return;
    setResendSuccess(false);
    const res = await sendOTP();
    if (res.ok) {
      setCooldown(RESEND_COOLDOWN);
      setResendCount((c) => c + 1);
      setOtp("");
      setNotice(
        res.deliveryDisabled
          ? "Verification delivery is disabled in the current test environment."
          : `We sent a sign-in code to ${formatted}.`,
      );
      setResendSuccess(!res.deliveryDisabled);
      setTimeout(() => setResendSuccess(false), 4000);
    }
  };

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    let res: MobileLoginVerifyResult;
    try {
      res = await verifyMobileLoginAction(challengeId ?? "", otp);
    } catch {
      res = { error: "Something went wrong. Please try again.", reason: "server" };
    }
    setLoading(false);

    if (!res.ok) {
      setError(res.error || "Something went wrong. Please try again.");
      // Wrong/expired code: hand the field back cleared so the next code can
      // be typed straight away.
      if (res.reason === "invalid_code") setOtp("");
      return;
    }

    // The session cookie was set by the server action. Reload so the auth
    // provider re-reads it — the proxy then bounces /login to `/`, where the
    // gate sees the new session. A client-side navigation would leave the
    // provider's session stale (null) and show the login card again.
    window.location.reload();
  };

  const canResend = cooldown === 0 && resendCount < RESEND_LIMIT;

  return (
    <main className="relative min-h-dvh w-full bg-[#3b176d]">
      <div
        className="relative h-dvh w-full overflow-hidden"
        style={{
          backgroundColor: HERO_BG,
          backgroundImage: HERO_IMAGE,
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
        }}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{ background: HERO_SCRIM }}
        />

        <div className="relative grid h-full lg:grid-cols-2">
          <div aria-hidden className="hidden lg:block" />

          <div className="flex items-center justify-center overflow-y-auto p-5 sm:p-6 lg:justify-end lg:p-8 lg:pr-28 xl:p-12 xl:pr-52">
            <div className="my-auto w-full max-w-[420px] rounded-[26px] border border-line bg-white p-6 shadow-[0_28px_64px_-24px_rgba(24,10,60,0.55)] sm:p-8">
              <header className="flex flex-col items-center gap-2.5">
                <img
                  src="/_Group/webwrite-logo.png"
                  alt="Brij Mithas"
                  width={515}
                  height={544}
                  draggable={false}
                  className="w-auto select-none object-contain"
                  style={{ height: 32 }}
                />
                <p className="text-[9px] font-bold tracking-[0.24em] text-brand">
                  SAAS CONTROL PANEL
                </p>
              </header>

              <h1 className="mt-6 text-center text-[25px] font-bold tracking-tight text-ink">
                {step === "enter" ? "Welcome back" : "Check your phone"}
              </h1>
              <p className="mt-1.5 text-center text-[13.5px] text-muted">
                {step === "enter"
                  ? "Sign in securely to your control center"
                  : `Sign-in code for ${formatted}`}
              </p>

              {step === "enter" ? (
                <form onSubmit={handleSendOTP} className="mt-6 space-y-4">
                  <label className="block">
                    <span className="mb-1.5 flex items-center gap-1 text-[13px] font-semibold text-ink2">
                      Mobile number
                    </span>
                    <span className="relative block">
                      <Phone
                        size={16}
                        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
                      />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="XXXXX XXXXX"
                        className={inputClass}
                        autoComplete="tel-national"
                        inputMode="numeric"
                        autoFocus
                      />
                    </span>
                  </label>

                  {TURNSTILE_ENABLED && (
                    <div className="flex flex-col items-center gap-1.5">
                      <TurnstileWidget
                        key={turnstileKey}
                        siteKey={TURNSTILE_SITE_KEY}
                        onToken={setTurnstileToken}
                      />
                      {!turnstileToken && (
                        <span className="text-center text-[12px] leading-snug text-muted">
                          Complete the security check to continue.
                        </span>
                      )}
                    </div>
                  )}

                  {error && (
                    <div className="rounded-xl border border-line bg-surface2 px-3.5 py-2.5 text-[13px] leading-snug font-semibold text-danger">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || cooldown > 0 || (TURNSTILE_ENABLED && !turnstileToken)}
                    className={btnClass}
                  >
                    {loading ? (
                      <>
                        <span aria-hidden="true" className="block h-3.5 w-10 rounded-full skeleton sk-shimmer" />
                        Sending code…
                      </>
                    ) : cooldown > 0 ? (
                      `Try again in ${cooldown}s`
                    ) : (
                      <>
                        <ArrowRight size={16} />
                        Send sign-in code
                      </>
                    )}
                  </button>

                  <p className="text-center text-[12px] leading-snug text-muted">
                    <ShieldCheck
                      size={14}
                      className="mr-1 inline-block align-middle text-brand"
                    />
                    Only authorized team members can access.
                  </p>
                </form>
              ) : (
                <form onSubmit={handleVerifyOTP} className="mt-6 space-y-4">
                  <label className="block">
                    <span className="mb-1.5 flex items-center gap-1 text-[13px] font-semibold text-ink2">
                      Sign-in code
                    </span>
                    <span className="relative block">
                      <KeyRound
                        size={16}
                        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
                      />
                      <input
                        type="text"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="Enter your code"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="[0-9]*"
                        maxLength={6}
                        className={inputClass + " pl-10 tracking-[0.3em]"}
                        autoFocus
                      />
                    </span>
                  </label>

                  {notice && !error && (
                    <div className="rounded-xl bg-brandsoft px-3.5 py-2.5 text-[13px] font-semibold text-brand">
                      {notice}
                    </div>
                  )}
                  {error && (
                    <div className="rounded-xl border border-line bg-surface2 px-3.5 py-2.5 text-[13px] leading-snug font-semibold text-danger">
                      {error}
                    </div>
                  )}
                  {resendSuccess && (
                    <p className="text-center text-[12px] font-semibold text-success">
                      New code sent! Please use the latest one.
                    </p>
                  )}

                  {/* Resend spends another SMS, so it is bot-protected too. */}
                  {TURNSTILE_ENABLED && (
                    <div className="flex flex-col items-center gap-1.5">
                      <TurnstileWidget
                        key={turnstileKey}
                        siteKey={TURNSTILE_SITE_KEY}
                        onToken={setTurnstileToken}
                      />
                      {!turnstileToken && (
                        <span className="text-center text-[12px] leading-snug text-muted">
                          Complete the security check to resend.
                        </span>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || otp.length !== 6 || !challengeId}
                    className={btnClass}
                  >
                    {loading ? (
                      <>
                        <span aria-hidden="true" className="block h-3.5 w-10 rounded-full skeleton sk-shimmer" />
                        Verifying…
                      </>
                    ) : (
                      <>
                        <ArrowRight size={16} />
                        Verify &amp; continue
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between gap-3 text-[13px]">
                    <button
                      type="button"
                      onClick={back}
                      className="font-semibold text-ink2 transition hover:text-ink"
                    >
                      ← Change mobile
                    </button>
                    <button
                      type="button"
                      disabled={!canResend || loading || (TURNSTILE_ENABLED && !turnstileToken)}
                      onClick={handleResendOTP}
                      className="font-semibold text-brand transition hover:underline disabled:pointer-events-none disabled:opacity-50"
                    >
                      {!canResend && resendCount >= RESEND_LIMIT
                        ? "Resend limit reached"
                        : cooldown > 0
                          ? `Resend in ${cooldown}s`
                          : `Resend code (${resendCount}/${RESEND_LIMIT})`}
                    </button>
                  </div>
                </form>
              )}

              <p className="mt-6 text-center text-[11px] text-muted">
                © 2026 Brij Mithas. All rights reserved.
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
