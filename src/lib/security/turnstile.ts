// Server-only Turnstile gate for the restaurant dashboard login.
//
// Same credential as the Super Admin login: the shared Dashboard Vault row
// ("Cloudflare Turnstile") is read through the service-role client, so the
// secret is never a NEXT_PUBLIC_ value, never logged and never sent to the
// browser. Outside production a server-only TURNSTILE_SECRET_KEY may pin
// Cloudflare's documented test keys; production always reads the Vault.

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const VAULT_CREDENTIAL_NAME = "Cloudflare Turnstile";

export type TurnstileGate = { ok: true } | { ok: false; reason: "failed" | "unavailable" };

export const TURNSTILE_FAILED_MESSAGE = "Security verification failed. Please try again.";
export const TURNSTILE_UNAVAILABLE_MESSAGE =
  "Security verification is temporarily unavailable. Please try again.";

/** Secret lookup: dev env override first, then the shared Vault credential. */
async function readTurnstileSecret(): Promise<string | null> {
  if (process.env.NODE_ENV !== "production") {
    const override = process.env.TURNSTILE_SECRET_KEY;
    if (override && override.trim()) return override.trim();
  }

  try {
    const svc = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SECRET_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data: row, error: rowErr } = await svc
      .from("vault_credentials")
      .select("secret_reference")
      .eq("name", VAULT_CREDENTIAL_NAME)
      .eq("status", "active")
      .not("secret_reference", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const ref = row?.secret_reference;
    if (rowErr || !ref) return null;

    const { data: secret, error } = await svc.rpc("vault_credential_read", { p_secret_id: ref });
    if (error || typeof secret !== "string" || !secret.trim()) return null;
    return secret.trim();
  } catch {
    return null;
  }
}

/** POST the token to Siteverify. Fails closed: any problem is a refusal. */
async function siteverify(
  secret: string,
  token: string,
  remoteIp?: string | null,
): Promise<{ ok: true } | { ok: false; reason: "failed" | "unavailable" }> {
  const form = new URLSearchParams();
  form.set("secret", secret);
  form.set("response", token);
  if (remoteIp) form.set("remoteip", remoteIp);

  let res: Response;
  try {
    res = await fetch(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  if (!res.ok) return { ok: false, reason: "unavailable" };

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return { ok: false, reason: "unavailable" };
  }

  const data = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  if (data.success === true) return { ok: true };
  return { ok: false, reason: "failed" };
}

/**
 * Validate a client-supplied Turnstile token server-side. Never throws: a
 * refusal (or an unreachable Vault/Siteverify) is always a closed door, so the
 * caller shows a safe message and no OTP is spent.
 */
export async function verifyTurnstile(
  token: string | null,
  remoteIp?: string | null,
): Promise<TurnstileGate> {
  if (!token || !token.trim()) return { ok: false, reason: "failed" };
  const secret = await readTurnstileSecret();
  if (!secret) return { ok: false, reason: "unavailable" };
  return siteverify(secret, token.trim(), remoteIp);
}
