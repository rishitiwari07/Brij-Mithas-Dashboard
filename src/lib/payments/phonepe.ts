import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createServiceRoleClient } from "@/lib/supabase/admin";

/**
 * Server-only PhonePe Payment Gateway client for SMS-wallet recharge.
 *
 * Credentials live in Supabase Vault and are read per request through the
 * service-role-only `phonepe_read_*` RPCs. They never reach the browser, never
 * appear in a log line, and are never returned from an action.
 *
 * PhonePe is NOT configured in this project yet: `loadPhonePeConfig()` returns
 * null until the owner saves the credentials, and every caller treats null as
 * "recharge unavailable" instead of sending a malformed charge.
 *
 * Webhook authentication follows PhonePe's two documented modes:
 *   SHA  — `Authorization: SHA256(username:password)`
 *   HMAC — `x-phonepe-checksum-key-id` + `phonepe-checksum-signature` over the
 *          raw body with the checksum secret key
 */

export type PhonePeEnv = "sandbox" | "production";

export interface PhonePeConfig {
  merchantId: string;
  clientId: string;
  clientSecret: string;
  env: PhonePeEnv;
  webhookMode: "sha" | "hmac";
  webhookUsername: string;
  webhookPassword: string;
  webhookSecret: string;
  webhookKeyId: string;
}

const BASES: Record<PhonePeEnv, string> = {
  production: "https://api.phonepe.com/apis",
  sandbox: "https://api-preprod.phonepe.com/apis/pg-sandbox",
};

export function phonePeBaseUrl(env: PhonePeEnv): string {
  return BASES[env] ?? BASES.production;
}

const asText = (r: { data: unknown }): string => (typeof r.data === "string" ? r.data.trim() : "");

/** Reads the full credential set; null when the charge credentials are absent. */
export async function loadPhonePeConfig(): Promise<PhonePeConfig | null> {
  try {
    const svc = createServiceRoleClient();
    const [mid, cid, csec, env, mode, wuser, wpass, wsec, wkid] = await Promise.all([
      svc.rpc("phonepe_read_merchant_id"),
      svc.rpc("phonepe_read_client_id"),
      svc.rpc("phonepe_read_client_secret"),
      svc.rpc("phonepe_read_env"),
      svc.rpc("phonepe_read_webhook_mode"),
      svc.rpc("phonepe_read_webhook_username"),
      svc.rpc("phonepe_read_webhook_password"),
      svc.rpc("phonepe_read_webhook_secret"),
      svc.rpc("phonepe_read_webhook_key_id"),
    ]);

    const merchantId = asText(mid);
    const clientId = asText(cid);
    const clientSecret = asText(csec);
    if (!merchantId || !clientId || !clientSecret) return null;

    const webhookSecret = asText(wsec);
    const explicit = asText(mode).toLowerCase();
    const webhookMode: "sha" | "hmac" =
      explicit === "sha" ? "sha" : explicit === "hmac" ? "hmac" : webhookSecret ? "hmac" : "sha";

    return {
      merchantId,
      clientId,
      clientSecret,
      env: asText(env) === "sandbox" ? "sandbox" : "production",
      webhookMode,
      webhookUsername: asText(wuser),
      webhookPassword: asText(wpass),
      webhookSecret,
      webhookKeyId: asText(wkid),
    };
  } catch {
    return null;
  }
}

async function accessToken(cfg: PhonePeConfig): Promise<string | null> {
  try {
    const res = await fetch(`${phonePeBaseUrl(cfg.env)}/identity-manager/v1/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        grant_type: "client_credentials",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const body = (await res.json().catch(() => null)) as { access_token?: string } | null;
    return body?.access_token ?? null;
  } catch {
    return null;
  }
}

export type PhonePeCharge =
  | { ok: true; redirectUrl: string; providerOrderId: string }
  | { ok: false; error: string };

/** Creates a Standard Checkout charge; the browser is sent to `redirectUrl`. */
export async function createPhonePeCharge(
  cfg: PhonePeConfig,
  input: { merchantOrderId: string; amountInPaise: number; redirectUrl: string },
): Promise<PhonePeCharge> {
  const token = await accessToken(cfg);
  if (!token) return { ok: false, error: "Could not authenticate with the payment provider." };

  try {
    const res = await fetch(`${phonePeBaseUrl(cfg.env)}/pg/checkout/v2/pay`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `O-Bearer ${token}`,
        "X-MERCHANT-ID": cfg.merchantId,
      },
      body: JSON.stringify({
        merchantOrderId: input.merchantOrderId,
        amount: input.amountInPaise,
        paymentFlow: {
          type: "PG_CHECKOUT",
          merchantUrls: { redirectUrl: input.redirectUrl },
        },
        metaInfo: { udf1: "sms_wallet" },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await res.json().catch(() => null)) as
      | { orderId?: string; redirectUrl?: string; message?: string }
      | null;
    if (!res.ok || !body?.redirectUrl) {
      return { ok: false, error: body?.message || "The payment provider rejected the request." };
    }
    return { ok: true, redirectUrl: String(body.redirectUrl), providerOrderId: String(body.orderId ?? "") };
  } catch {
    return { ok: false, error: "Could not reach the payment provider." };
  }
}

export interface PhonePeStatus {
  state: string;
  amount: number | null;
  transactionId: string | null;
}

/** Authoritative server-side payment status; null when PhonePe cannot be reached. */
export async function getPhonePeOrderStatus(
  cfg: PhonePeConfig,
  merchantOrderId: string,
): Promise<PhonePeStatus | null> {
  const token = await accessToken(cfg);
  if (!token) return null;
  try {
    const res = await fetch(
      `${phonePeBaseUrl(cfg.env)}/pg/checkout/v2/order/${encodeURIComponent(merchantOrderId)}/status`,
      {
        method: "GET",
        headers: { Authorization: `O-Bearer ${token}`, "X-MERCHANT-ID": cfg.merchantId },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!res.ok) return null;
    const body = (await res.json().catch(() => null)) as
      | { state?: string; amount?: number; paymentDetails?: { transactionId?: string; state?: string }[] }
      | null;
    if (!body?.state) return null;
    const txn = body.paymentDetails?.find((p) => p.state === "COMPLETED") ?? body.paymentDetails?.[0];
    return {
      state: String(body.state),
      amount: typeof body.amount === "number" ? body.amount : null,
      transactionId: txn?.transactionId ?? null,
    };
  } catch {
    return null;
  }
}

const safeEqual = (a: string, b: string): boolean => {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
};

export interface WebhookAuthResult {
  ok: boolean;
  reason: string;
}

/**
 * Verifies a PhonePe webhook against the configured mode. Fails closed: an
 * unconfigured webhook, a missing header or a mismatched value never returns ok.
 */
export function verifyWebhookAuth(
  cfg: PhonePeConfig,
  request: Request,
  rawBody: string,
): WebhookAuthResult {
  if (cfg.webhookMode === "hmac") {
    if (!cfg.webhookSecret) return { ok: false, reason: "webhook_not_configured" };
    const keyId = request.headers.get("x-phonepe-checksum-key-id") ?? "";
    const signature = (request.headers.get("phonepe-checksum-signature") ?? "").trim();
    if (!signature) return { ok: false, reason: "missing_signature" };
    if (cfg.webhookKeyId && keyId && !safeEqual(keyId, cfg.webhookKeyId)) {
      return { ok: false, reason: "key_id_mismatch" };
    }
    const mac = createHmac("sha256", cfg.webhookSecret).update(rawBody, "utf8");
    const candidates = [mac.digest("hex"), createHmac("sha256", cfg.webhookSecret).update(rawBody, "utf8").digest("base64")];
    const provided = signature.replace(/^sha256\s+/i, "");
    return candidates.some((c) => safeEqual(c, provided))
      ? { ok: true, reason: "hmac" }
      : { ok: false, reason: "signature_mismatch" };
  }

  // SHA mode: Authorization = SHA256(username:password), plus Basic tolerance.
  if (!cfg.webhookUsername || !cfg.webhookPassword) return { ok: false, reason: "webhook_not_configured" };
  const header = (request.headers.get("authorization") ?? request.headers.get("x-verify") ?? "").trim();
  if (!header) return { ok: false, reason: "missing_authorization" };
  const pair = `${cfg.webhookUsername}:${cfg.webhookPassword}`;
  const provided = header.replace(/^(basic|sha256)\s+/i, "");
  const candidates = [
    createHash("sha256").update(pair, "utf8").digest("hex"),
    createHash("sha256").update(pair, "utf8").digest("base64"),
    Buffer.from(pair, "utf8").toString("base64"),
  ];
  return candidates.some((c) => safeEqual(c, provided))
    ? { ok: true, reason: "sha" }
    : { ok: false, reason: "authorization_mismatch" };
}
