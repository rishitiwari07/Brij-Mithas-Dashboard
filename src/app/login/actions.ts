"use server";

// Restaurant Dashboard mobile sign-in: request + verify, on the server.
//
// Supabase Auth's phone provider is deliberately disabled for this project, so
// `signInWithOtp({ phone })` can never work here. Instead the dashboard owns
// the whole flow exactly like the Super Admin login does: authorization first,
// then a hashed challenge in restaurant_otp_challenges (RLS on, zero policies,
// service role only), SMS delivery through the shared Renflair transport
// behind the OTP_DELIVERY_ENABLED gate, and finally a real Supabase Auth
// session minted through the generateLink bridge - so middleware, RLS and
// session reads cannot tell this sign-in from any other.
//
// Domain isolation: every lookup below is restaurant_admin_users. A platform
// (Super Admin) identity is never consulted and never authorised here.

import { createHash, randomInt, randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { canEnterDashboard } from "@/lib/access";
import { NOT_AUTHORISED_MESSAGE } from "@/lib/messages";
import { recordLogin } from "@/lib/supabase/logs";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  TURNSTILE_FAILED_MESSAGE,
  TURNSTILE_UNAVAILABLE_MESSAGE,
  verifyTurnstile,
} from "@/lib/security/turnstile";
import { deliveryEnabled, sendRenflairSms } from "@infra/otp/renflair";

// Policy lives here and is passed into the SQL RPCs, so the database and the
// messaging copy can never drift apart (same numbers as Super Admin lib/otp.ts).
const OTP_TTL_S = 300; // 5 minutes
const OTP_MAX_ATTEMPTS = 5;
const OTP_WINDOW_S = 900; // 15 minutes, max 3 requests per number
const OTP_MAX_PER_WINDOW = 3;
const OTP_COOLDOWN_S = 60;

const PURPOSE = "login_verification";
const METHOD = "mobile";

const INVALID_MSG = "Wrong OTP! Please tap Resend code to get a new code.";
const EXPIRED_MSG = "This code has expired. Please tap Resend code to get a new code.";
const LOCKED_MSG = "Too many attempts. Please tap Resend code to get a new code.";
const SIGNIN_FAILED_MSG = "Something went wrong. Please try again.";
const SEND_FAILED_MSG = "Unable to send OTP. Please try again.";
// Wallet exhausted: the restaurant is real and authorised, but its SMS wallet
// has no credit left. Deliberately user-facing and free of wallet ids, SQL
// errors, provider detail and Vault state.
const WALLET_EMPTY_MSG = "Your SMS wallet is empty. Please recharge your wallet to continue.";

export interface MobileLoginSendResult {
  ok?: boolean;
  error?: string;
  reason?:
    | "invalid_phone"
    | "turnstile"
    | "turnstile_unavailable"
    | "not_authorized"
    | "rate_limited"
    | "provider"
    | "send_failed"
    | "wallet_empty"
    | "server";
  /** Seconds the caller must wait before requesting another code. */
  retryAfter?: number;
  challengeId?: string;
  expiresAt?: string;
  /** Masked destination only - never the raw number. */
  masked?: string;
  deliveryDisabled?: boolean;
}

export interface MobileLoginVerifyResult {
  ok?: boolean;
  error?: string;
  reason?: "invalid_code" | "expired" | "locked" | "not_authorized" | "server";
}

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

/** What the visitor typed: a valid 10-digit Indian mobile, or null. */
function normalizeTypedPhone(raw: unknown): string | null {
  // String() first: server-action arguments are attacker-supplied, so a number
  // or object must degrade to "no match", never to a crash.
  const digits = String(raw ?? "").replace(/\D/g, "");
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/** Mirrors public.normalise_phone(): digits only, rightmost 10, or null. */
function normaliseStoredPhone(raw: unknown): string | null {
  const digits = String(raw ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : null;
}

/** Last four only - never the full number. */
const maskPhone = (phone: string) => `••••${phone.slice(-4)}`;

/** Same server-only switch the client uses to decide whether to render the widget. */
const turnstileEnabled = () => (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "").trim().length > 0;

async function clientIp(): Promise<string | null> {
  try {
    const hdrs = await headers();
    return (
      hdrs.get("cf-connecting-ip") ??
      hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      null
    );
  } catch {
    return null;
  }
}

/**
 * The roster row this number belongs to - the challenge's FK subject.
 * Authorization itself is decided by the member_level RPC (the database owns
 * that rule); this lookup only needs the id to hang the challenge on.
 * ponytail: full roster scan per login request (no expression index on
 * normalise_phone(mobile)) - add a resolver RPC + expression index if the
 * roster ever makes this noticeable.
 */
async function findActiveAdminByPhone(svc: ReturnType<typeof createServiceRoleClient>, mobile: string) {
  const { data, error } = await svc
    .from("restaurant_admin_users")
    .select("id, mobile, restaurant_id")
    .eq("status", "active")
    .not("mobile", "is", null);
  if (error) return null;
  // The stored format is free-form (+91…, 0…, spaces), so the comparison runs
  // through the same normalisation the database uses. The restaurant id comes
  // from this roster row, so the wallet tenant is always server-derived and
  // never taken from the request.
  for (const row of data ?? []) {
    if (normaliseStoredPhone(row.mobile) === mobile) {
      return { id: String(row.id), restaurantId: String(row.restaurant_id) };
    }
  }
  return null;
}

/** Step 1 — authorize the number, create a challenge, hand it to Renflair. */
export async function requestMobileLoginAction(
  phone: string,
  turnstileToken: string,
): Promise<MobileLoginSendResult> {
  try {
    const mobile = normalizeTypedPhone(phone);
    if (!mobile) return { error: "Please enter a valid 10-digit mobile number.", reason: "invalid_phone" };

    // Bot protection before any lookup, challenge or SMS spend. Fails closed.
    if (turnstileEnabled()) {
      const gate = await verifyTurnstile(turnstileToken, await clientIp());
      if (!gate.ok) {
        return gate.reason === "unavailable"
          ? { error: TURNSTILE_UNAVAILABLE_MESSAGE, reason: "turnstile_unavailable" }
          : { error: TURNSTILE_FAILED_MESSAGE, reason: "turnstile" };
      }
    }

    // Authorization BEFORE any challenge exists: an ineligible number never
    // gets a row, a cooldown or a provider call, and the answer it gets is the
    // same generic one the screen has always shown for unknown numbers.
    const supabase = await createClient();
    const { data: level, error: levelError } = await supabase.rpc("member_level", {
      p_email: null,
      p_phone: `+91${mobile}`,
    });
    if (levelError) {
      return { error: "Unable to verify access right now. Please try again.", reason: "server" };
    }
    if (!canEnterDashboard(level)) {
      return { error: NOT_AUTHORISED_MESSAGE, reason: "not_authorized" };
    }

    const svc = createServiceRoleClient();
    const identity = await findActiveAdminByPhone(svc, mobile);
    if (!identity) return { error: NOT_AUTHORISED_MESSAGE, reason: "not_authorized" };

    const challengeId = randomUUID();
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const masked = maskPhone(mobile);
    const delivery = deliveryEnabled();

    // SMS WALLET. One successfully delivered OTP SMS costs exactly one credit
    // from THIS restaurant's isolated wallet (tenant derived from the roster
    // row above, never from the request). The credit is reserved BEFORE any
    // provider call, atomically, so two simultaneous logins against a single
    // credit cannot both send - the database row lock decides the winner and
    // the loser is told its wallet is empty. Nothing is charged when the send
    // fails: the reservation is released.
    let reserved = false;
    if (delivery) {
      const reserve = await reserveWalletCredit(svc, identity.restaurantId, challengeId, masked, mobile);
      if (reserve.status === "insufficient" || reserve.status === "suspended") {
        return { error: WALLET_EMPTY_MSG, reason: "wallet_empty" };
      }
      if (reserve.status === "error") {
        return { error: SEND_FAILED_MSG, reason: "server" };
      }
      reserved = true;
    }

    // Give the reserved credit back on any path where no SMS was delivered.
    const releaseReservation = async (detail: string) => {
      if (!reserved) return;
      reserved = false;
      try {
        await svc.rpc("sms_wallet_release", { p_ref: challengeId, p_error: detail });
      } catch {
        /* the reserved credit is released by the DB; a client hiccup must not break login */
      }
    };

    const { data, error: rpcErr } = await svc.rpc("restaurant_otp_request", {
      p_id: challengeId,
      p_admin: identity.id,
      p_purpose: PURPOSE,
      p_method: METHOD,
      p_masked: masked,
      p_hash: sha256(`${challengeId}:${code}`),
      p_ttl_seconds: OTP_TTL_S,
      p_cooldown_seconds: OTP_COOLDOWN_S,
      p_window_seconds: OTP_WINDOW_S,
      p_max_per_window: OTP_MAX_PER_WINDOW,
    });
    if (rpcErr) {
      await releaseReservation("challenge create failed");
      return { error: SEND_FAILED_MSG, reason: "server" };
    }
    const result = (data ?? {}) as { status?: string; retry_after?: number; expires_at?: string };
    if (result.status === "rate_limited") {
      await releaseReservation("rate limited");
      const wait = Math.max(1, Number(result.retry_after) || OTP_COOLDOWN_S);
      return {
        error: `Please wait ${wait} seconds before requesting another code.`,
        reason: "rate_limited",
        retryAfter: wait,
      };
    }
    if (result.status !== "ok" || !result.expires_at) {
      await releaseReservation("challenge rejected");
      return { error: SEND_FAILED_MSG, reason: "server" };
    }
    const expiresAt = String(result.expires_at);

    if (!delivery) {
      // The challenge exists (limits and supersede behave normally) but nothing
      // was sent and nothing was reserved - say so plainly instead of claiming
      // a code is on its way.
      return { ok: true, challengeId, expiresAt, masked, deliveryDisabled: true };
    }

    const sent = await sendSms(mobile, code);
    if (!sent.ok) {
      // Never leave a challenge behind that no code ever reached, and never
      // charge the restaurant for a send that failed.
      await svc.from("restaurant_otp_challenges").delete().eq("id", challengeId);
      await releaseReservation(sent.detail ?? "provider send failed");
      await recordProviderEvent(svc, false, sent.detail ?? "provider send failed");
      if (sent.notConfigured) return { error: "SMS sending is not configured.", reason: "provider" };
      return { error: SEND_FAILED_MSG, reason: "send_failed" };
    }

    // Delivered: consume the reservation (marks the usage row sent and writes
    // the otp_usage ledger entry). Idempotent - never charges twice.
    try {
      await svc.rpc("sms_wallet_consume", { p_ref: challengeId, p_provider_ref: null });
    } catch {
      /* the reserved credit already left the balance; a consume hiccup is recoverable */
    }
    reserved = false;
    await recordProviderEvent(svc, true, "sent");

    return { ok: true, challengeId, expiresAt, masked };
  } catch (e) {
    // No phone number in the log line: a destination never belongs in stdout.
    console.error("[login] requestMobileLoginAction failed:", e instanceof Error ? e.message : e);
    return { error: SEND_FAILED_MSG, reason: "server" };
  }
}

/** Vault read + shared Renflair transport. The key never leaves this server. */
async function sendSms(phone: string, otp: string): Promise<{ ok: boolean; notConfigured?: boolean; detail?: string }> {
  let apiKey: unknown;
  try {
    const { data, error } = await createServiceRoleClient().rpc("renflair_read_api_key");
    if (error) return { ok: false, notConfigured: true, detail: "vault credential unreadable" };
    apiKey = data;
  } catch {
    return { ok: false, notConfigured: true, detail: "vault credential unreadable" };
  }
  if (!apiKey || typeof apiKey !== "string" || !apiKey.trim()) {
    return { ok: false, notConfigured: true, detail: "no vault credential saved" };
  }
  return sendRenflairSms({ apiKey, phone, otp });
}

/**
 * Reserve exactly one wallet credit for this login attempt, atomically. The
 * tenant is the restaurant id resolved from the roster row; the ref is the
 * challenge id, which doubles as the usage row id so a retried call replays
 * instead of debiting twice. Returns a status the caller maps to user copy.
 */
async function reserveWalletCredit(
  svc: ReturnType<typeof createServiceRoleClient>,
  restaurantId: string,
  ref: string,
  masked: string,
  mobile: string,
): Promise<{ status: "ok" | "replay" | "insufficient" | "suspended" | "error" }> {
  try {
    const { data, error } = await svc.rpc("sms_wallet_reserve", {
      p_restaurant_id: restaurantId,
      p_ref: ref,
      p_credits: 1,
      p_purpose: PURPOSE,
      p_masked: masked,
      p_recipient_hash: sha256(mobile),
      p_created_by: null,
    });
    if (error) return { status: "error" };
    const status = String((data as { status?: string } | null)?.status ?? "");
    if (status === "ok") return { status: "ok" };
    if (status === "replay") return { status: "replay" };
    if (status === "insufficient") return { status: "insufficient" };
    if (status === "suspended") return { status: "suspended" };
    return { status: "error" };
  } catch {
    return { status: "error" };
  }
}

/**
 * Safe operational record of a provider call. Stores no key, no OTP and no raw
 * destination - only the outcome and the transport's own safe detail string.
 */
async function recordProviderEvent(
  svc: ReturnType<typeof createServiceRoleClient>,
  ok: boolean,
  detail: string,
): Promise<void> {
  try {
    await svc.from("otp_provider_events").insert({
      kind: "send",
      ok,
      detail: detail.slice(0, 500),
      actor: "restaurant-login",
    });
  } catch {
    // Observability must never break the login path.
  }
}

/**
 * Step 2 — verify the code, then create a real Supabase Auth session in
 * cookies so the rest of the app (middleware, RLS, session reads) cannot tell
 * this sign-in from any other.
 *
 * Bridge: the verified challenge proves the visitor controls that roster
 * member's number, and the code was minted only for that member, so GoTrue is
 * asked for a one-time magic-link token for the same auth user (generateLink
 * renders the token and never sends anything) and the cookie-adapter client
 * consumes it immediately. The OTP was the whole credential - there is no
 * second login method and no password to bypass.
 */
export async function verifyMobileLoginAction(
  challengeId: string,
  token: string,
): Promise<MobileLoginVerifyResult> {
  try {
    const code = String(token ?? "").replace(/\D/g, "");
    if (!challengeId || !/^\d{6}$/.test(code)) return { error: INVALID_MSG, reason: "invalid_code" };

    const svc = createServiceRoleClient();

    // Nothing is signed in yet, so the subject and its status are re-read here
    // rather than trusted from the moment the challenge was created.
    const { data: challenge, error: challengeErr } = await svc
      .from("restaurant_otp_challenges")
      .select("restaurant_admin_id, purpose, method")
      .eq("id", challengeId)
      .maybeSingle();
    if (
      challengeErr ||
      !challenge ||
      challenge.purpose !== PURPOSE ||
      challenge.method !== METHOD
    ) {
      return { error: INVALID_MSG, reason: "invalid_code" };
    }

    const { data: identity, error: identityErr } = await svc
      .from("restaurant_admin_users")
      .select("id, email, mobile, full_name, status")
      .eq("id", challenge.restaurant_admin_id)
      .maybeSingle();
    if (identityErr || !identity || identity.status !== "active") {
      return { error: INVALID_MSG, reason: "invalid_code" };
    }

    const { data: verdict, error: verifyErr } = await svc.rpc("restaurant_otp_verify", {
      p_id: challengeId,
      p_admin: identity.id,
      p_purpose: PURPOSE,
      p_code: code,
      p_max_attempts: OTP_MAX_ATTEMPTS,
    });
    const status = verifyErr ? "" : String(verdict ?? "");
    if (status === "expired") return { error: EXPIRED_MSG, reason: "expired" };
    if (status === "locked") return { error: LOCKED_MSG, reason: "locked" };
    if (status !== "ok") return { error: INVALID_MSG, reason: "invalid_code" };

    const rawEmail = String(identity.email ?? "").trim().toLowerCase();
    // Email is optional on Role & Access team members (e.g. phone-only staff).
    // Always mint/resolve a dedicated dashboard auth email so Auth sessions
    // never depend on or collide with phone-only Rider/Customer OTP users.
    const email = rawEmail || `rd.${identity.id}@auth.brijmithas.internal`;

    // Ensure the auth user exists. Setting rd_member_id lets
    // handle_new_admin_user link the roster row safely without phone collisions.
    const { data: created, error: createErr } = await svc.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { name: identity.full_name ?? "" },
      app_metadata: { rd_member_id: identity.id },
    });
    if (createErr && createErr.status !== 422 && createErr.code !== "email_exists") {
      console.error("[login] auth user create failed:", createErr.code ?? createErr.message);
      return { error: SIGNIN_FAILED_MSG, reason: "server" };
    }

    const { data: link, error: genErr } = await svc.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    const authUserId = link?.user?.id ?? created?.user?.id;
    if (authUserId) {
      await Promise.all([
        svc
          .from("restaurant_admin_users")
          .update({ auth_user_id: authUserId, updated_at: new Date().toISOString() })
          .eq("id", identity.id)
          .neq("auth_user_id", authUserId),
        svc
          .from("restaurant_admin_users")
          .update({ auth_user_id: authUserId, updated_at: new Date().toISOString() })
          .eq("id", identity.id)
          .is("auth_user_id", null),
        link?.user?.app_metadata?.rd_member_id !== identity.id
          ? svc.auth.admin.updateUserById(authUserId, {
              app_metadata: { ...(link?.user?.app_metadata ?? {}), rd_member_id: identity.id },
            })
          : Promise.resolve(),
      ]);
    }
    const tokenHash = link?.properties?.hashed_token;
    if (genErr || !tokenHash) {
      console.error("[login] generateLink failed:", genErr?.code ?? genErr?.message ?? "no token");
      return { error: SIGNIN_FAILED_MSG, reason: "server" };
    }

    const supabase = await createClient();
    const { data: verified, error: verErr } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: "magiclink",
    });
    if (verErr || !verified.session) {
      console.error("[login] session bridge failed:", verErr?.code ?? verErr?.message ?? "no session");
      return { error: SIGNIN_FAILED_MSG, reason: "server" };
    }

    // Same gate as the send step: the session is only useful if this auth user
    // still maps to an ACTIVE roster member. Ask the database, then drop
    // anyone it would refuse anyway.
    const { data: level } = await supabase.rpc("current_member_level");
    if (!canEnterDashboard(level)) {
      await supabase.auth.signOut();
      return { error: NOT_AUTHORISED_MESSAGE, reason: "not_authorized" };
    }

    // Record the successful login in login_history.
    await recordLogin({ staff_member: String(identity.mobile ?? ""), login_method: "SMS OTP" }).catch(
      () => {},
    );

    return { ok: true };
  } catch (e) {
    console.error("[login] verifyMobileLoginAction failed:", e instanceof Error ? e.message : e);
    return { error: SIGNIN_FAILED_MSG, reason: "server" };
  }
}
