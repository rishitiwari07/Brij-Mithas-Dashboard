// VENDORED COPY — mirror of infrastructure/otp/smsWallet.ts for Vercel
// deployment (the dashboard build is self-contained and cannot reach files
// outside products/restaurant-dashboard). Keep in sync with the upstream file.
//
// Shared SMS-wallet pricing math. Pure and framework-free so both server
// actions and client previews import the exact same rounding rules, and the
// number a restaurant is shown before checkout is the number the database
// will credit. The authoritative rate lives in public.sms_wallet_settings and
// is SNAPSHOTTED onto each recharge order at purchase time — changing it never
// rewrites an existing balance or purchase.

/** Whole SMS credits a rupee amount buys at a given rate (floor, never rounds up). */
export function creditsForPaise(amountInPaise: number, smsPerRupee: number): number {
  if (!Number.isFinite(amountInPaise) || amountInPaise <= 0) return 0;
  if (!Number.isFinite(smsPerRupee) || smsPerRupee <= 0) return 0;
  return Math.floor((amountInPaise / 100) * smsPerRupee);
}

/** Rupees shown to the user (2 decimals), from integer paise. */
export function paiseToRupeeLabel(paise: number): string {
  const value = Number.isFinite(paise) ? paise / 100 : 0;
  return value.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/** Client rupee input -> integer paise. Returns null for anything unusable. */
export function rupeesInputToPaise(input: string | number): number | null {
  const value = typeof input === "number" ? input : Number(String(input).replace(/,/g, "").trim());
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
}
