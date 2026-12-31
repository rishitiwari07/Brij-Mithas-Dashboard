// VENDORED COPY — mirror of infrastructure/otp/renflair.ts for Vercel
// deployment (the dashboard build is self-contained and cannot reach files
// outside products/restaurant-dashboard). Keep in sync with the upstream file.
//
// Shared Renflair SMS delivery for the OTP flows of both apps: the Super
// Admin OTP service (lib/providers/otpDelivery.ts) and the Restaurant
// Dashboard mobile login actions.
//
// Nothing here sends unless OTP_DELIVERY_ENABLED=true - a server env var, never
// NEXT_PUBLIC_, never reachable from a client. The API key is passed in by the
// caller (read from supabase_vault on every send) and never logged, stored or
// echoed back.

/** Renflair transactional SMS gateway. Query params are set via URLSearchParams. */
const RENFLAIR_ENDPOINT = "https://sms.renflair.in/V1.php";

export interface DeliveryResult {
  ok: boolean;
  /** Credential/transport missing - the caller shows "not configured", not "send failed". */
  notConfigured?: boolean;
  /** Safe to audit: never the API key and never the URL with its query string. */
  detail?: string;
}

/** Server-only master switch. Absent or anything but "true" = no delivery. */
export function deliveryEnabled(): boolean {
  return process.env.OTP_DELIVERY_ENABLED === "true";
}

/**
 * GET the Renflair endpoint with API/PHONE/OTP. The key travels only to the
 * fixed https host above (redirects refused so it cannot be bounced elsewhere),
 * and non-2xx, empty, non-JSON or explicitly-failed bodies all count as failure.
 */
export async function sendRenflairSms(input: {
  apiKey: string;
  phone: string;
  otp: string;
}): Promise<DeliveryResult> {
  const url = new URL(RENFLAIR_ENDPOINT);
  url.searchParams.set("API", input.apiKey);
  url.searchParams.set("PHONE", input.phone);
  url.searchParams.set("OTP", input.otp);

  const where = `${url.origin}${url.pathname}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    return { ok: false, detail: `${where} unreachable: ${e instanceof Error ? e.name : "network error"}` };
  }
  if (!res.ok) return { ok: false, detail: `${where} returned HTTP ${res.status}` };

  const raw = await res.text().catch(() => "");
  if (!raw.trim()) return { ok: false, detail: `${where} returned an empty body` };
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return { ok: false, detail: `${where} returned a malformed body` };
  }
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const failed =
    b.success === false ||
    b.error === true ||
    (typeof b.error === "string" && b.error.length > 0) ||
    ["error", "fail", "failed", "invalid", "denied"].includes(String(b.status ?? "").toLowerCase()) ||
    ["error", "fail", "failed", "invalid", "denied"].includes(String(b.result ?? "").toLowerCase()) ||
    b.status === 0 ||
    b.result === 0;
  return failed ? { ok: false, detail: `${where} reported failure` } : { ok: true };
}
