// Runnable check for the Restaurant Dashboard mobile-login database layer and
// session bridge:
//
//   * restaurant_otp_request / restaurant_otp_verify - cooldown, supersede,
//     attempt ceiling, expiry, single-use, window, wrong subject/purpose
//   * grants - anon cannot read challenges or call either RPC
//   * the generateLink bridge - a verified challenge's subject becomes a real
//     Supabase Auth session that resolves an ACTIVE roster member and gets
//     NO platform (Super Admin) access, leaving super_admin_users untouched
//
// It never calls a delivery provider: no SMS or email can leave the system.
// Every challenge row it creates is deleted before it finishes.
//
// Usage: node scripts/verify-login-otp.mjs   (exits non-zero on any failure)
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
for (const line of env.split(/\r?\n/)) {
  const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
  if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
}
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SECRET = process.env.SUPABASE_SECRET_KEY;
if (!SUPABASE_URL || !PUBLISHABLE || !SECRET) {
  console.error("missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY / SUPABASE_SECRET_KEY");
  process.exit(1);
}

const base = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(SUPABASE_URL, SECRET, base);
const anon = createClient(SUPABASE_URL, PUBLISHABLE, base);

let failed = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${cond ? "" : "  " + extra}`);
  if (!cond) failed++;
};
const sha = (s) => createHash("sha256").update(s).digest("hex");
const code6 = (n) => String(n).padStart(6, "0");

const request = async (adminId, code) => {
  const id = randomUUID();
  const { data, error } = await svc.rpc("restaurant_otp_request", {
    p_id: id,
    p_admin: adminId,
    p_purpose: "login_verification",
    p_method: "mobile",
    p_masked: "••••0000",
    p_hash: sha(`${id}:${code}`),
    p_ttl_seconds: 300,
    p_cooldown_seconds: 60,
    p_window_seconds: 900,
    p_max_per_window: 3,
  });
  if (error) throw new Error(error.message);
  return { id, ...(data ?? {}) };
};

const verify = async (id, adminId, code, purpose = "login_verification") => {
  const { data, error } = await svc.rpc("restaurant_otp_verify", {
    p_id: id,
    p_admin: adminId,
    p_purpose: purpose,
    p_code: code,
    p_max_attempts: 5,
  });
  if (error) throw new Error(error.message);
  return String(data ?? "");
};

const set = async (id, patch) => {
  const { error } = await svc.from("restaurant_otp_challenges").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
};

// Test rows only: this admin's challenges are ephemeral (5-minute TTL).
const wipe = async (adminId) => {
  const { error } = await svc.from("restaurant_otp_challenges").delete().eq("restaurant_admin_id", adminId);
  if (error) throw new Error(error.message);
};

const { data: admin, error: adminErr } = await svc
  .from("restaurant_admin_users")
  .select("id, email, mobile, full_name, status")
  .eq("status", "active")
  .limit(1)
  .maybeSingle();
if (adminErr || !admin) {
  console.error("no active roster row: " + (adminErr?.message ?? ""));
  process.exit(1);
}
const ADMIN = admin.id;
console.log(`roster subject: ${admin.id} (${admin.email ?? "no email"}, status ${admin.status})`);

const { data: saBefore, error: saErr } = await svc.from("super_admin_users").select("id, auth_user_id");
if (saErr) {
  console.error("cannot read super_admin_users: " + saErr.message);
  process.exit(1);
}

try {
  await wipe(ADMIN);

  // --- A: happy path + single-use -------------------------------------
  const a = await request(ADMIN, code6(111111));
  check("A1 request returns ok with an expiry", a.status === "ok" && !!a.expires_at, JSON.stringify(a));
  check("A2 wrong code rejected", (await verify(a.id, ADMIN, code6(999999))) === "invalid");
  check("A3 correct code accepted", (await verify(a.id, ADMIN, code6(111111))) === "ok");
  check("A4 a verified code cannot be reused", (await verify(a.id, ADMIN, code6(111111))) === "invalid");
  await wipe(ADMIN);

  // --- B: cooldown -----------------------------------------------------
  await request(ADMIN, code6(222222));
  const b = await request(ADMIN, code6(333333));
  check(
    "B1 second request inside the cooldown is rate_limited",
    b.status === "rate_limited" && Number(b.retry_after) >= 1 && Number(b.retry_after) <= 60,
    JSON.stringify(b),
  );
  await wipe(ADMIN);

  // --- C: supersede ----------------------------------------------------
  const c1 = await request(ADMIN, code6(444444));
  await set(c1.id, { created_at: new Date(Date.now() - 70_000).toISOString() });
  const c2 = await request(ADMIN, code6(555555));
  check("C1 newer request accepted once the cooldown lapses", c2.status === "ok", JSON.stringify(c2));
  const { data: c1row } = await svc.from("restaurant_otp_challenges").select("superseded_at").eq("id", c1.id).maybeSingle();
  check("C2 older challenge is superseded", !!c1row?.superseded_at, JSON.stringify(c1row));
  check("C3 superseded code cannot verify", (await verify(c1.id, ADMIN, code6(444444))) === "invalid");
  check("C4 newest code verifies", (await verify(c2.id, ADMIN, code6(555555))) === "ok");
  await wipe(ADMIN);

  // --- D: expiry -------------------------------------------------------
  const d = await request(ADMIN, code6(666666));
  await set(d.id, { expires_at: new Date(Date.now() - 1_000).toISOString() });
  check("D1 expired code rejected", (await verify(d.id, ADMIN, code6(666666))) === "expired");
  await wipe(ADMIN);

  // --- E: attempt ceiling ---------------------------------------------
  const e = await request(ADMIN, code6(777777));
  const wrong = [];
  for (let i = 0; i < 5; i++) wrong.push(await verify(e.id, ADMIN, code6(i)));
  check("E1 five wrong guesses are all 'invalid'", wrong.every((v) => v === "invalid"), wrong.join(","));
  check("E2 sixth attempt locks the challenge", (await verify(e.id, ADMIN, code6(777777))) === "locked");
  await wipe(ADMIN);

  // --- F: request window ----------------------------------------------
  const f1 = await request(ADMIN, code6(111111));
  await set(f1.id, { created_at: new Date(Date.now() - 700_000).toISOString() });
  const f2 = await request(ADMIN, code6(222222));
  await set(f2.id, { created_at: new Date(Date.now() - 600_000).toISOString() });
  const f3 = await request(ADMIN, code6(333333));
  await set(f3.id, { created_at: new Date(Date.now() - 500_000).toISOString() });
  const f4 = await request(ADMIN, code6(444444));
  check(
    "F1 fourth request inside the window is rate_limited for the window",
    f4.status === "rate_limited" && Number(f4.retry_after) === 900,
    JSON.stringify(f4),
  );
  await wipe(ADMIN);

  // --- G: wrong subject / purpose -------------------------------------
  const g = await request(randomUUID(), code6(555555));
  check("G1 unknown roster id gets no challenge", g.status === "not_found", JSON.stringify(g));
  const g2 = await request(ADMIN, code6(666666));
  check("G2 another purpose cannot verify", (await verify(g2.id, ADMIN, code6(666666), "password_reset")) === "not_found");
  check("G3 another roster id cannot verify", (await verify(g2.id, randomUUID(), code6(666666))) === "not_found");
  await wipe(ADMIN);

  // --- H: grants -------------------------------------------------------
  const { data: anonRows, error: anonErr } = await anon.from("restaurant_otp_challenges").select("id").limit(1);
  check("H1 anon reads no challenge rows", !anonErr && (anonRows ?? []).length === 0, anonErr?.message ?? "");
  const { error: anonReq } = await anon.rpc("restaurant_otp_request", {
    p_id: randomUUID(),
    p_admin: ADMIN,
    p_purpose: "login_verification",
    p_method: "mobile",
    p_masked: "••••0000",
    p_hash: sha("x"),
    p_ttl_seconds: 300,
    p_cooldown_seconds: 60,
    p_window_seconds: 900,
    p_max_per_window: 3,
  });
  check("H2 anon cannot call restaurant_otp_request", !!anonReq, "rpc unexpectedly succeeded");
  const { error: anonVer } = await anon.rpc("restaurant_otp_verify", {
    p_id: randomUUID(),
    p_admin: ADMIN,
    p_purpose: "login_verification",
    p_code: code6(0),
    p_max_attempts: 5,
  });
  check("H3 anon cannot call restaurant_otp_verify", !!anonVer, "rpc unexpectedly succeeded");

  // --- I: session bridge + domain isolation ---------------------------
  if (!admin.email) {
    console.log("skip  I session bridge: the roster row carries no email to bridge to");
  } else {
    const email = String(admin.email).trim();
    const { error: createErr } = await svc.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { name: admin.full_name ?? "" },
    });
    check("I1 auth user exists (created now, or already did)", !createErr || createErr.status === 422, createErr?.message ?? "");

    const { data: link, error: genErr } = await svc.auth.admin.generateLink({ type: "magiclink", email });
    const tokenHash = link?.properties?.hashed_token;
    check("I2 generateLink renders a hashed token", !genErr && typeof tokenHash === "string", genErr?.message ?? "");

    let session = null;
    if (tokenHash) {
      const { data: verified, error: verErr } = await anon.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
      check("I3 the token hash becomes a real session", !verErr && !!verified?.session, verErr?.message ?? "");
      session = verified?.session ?? null;
    }

    if (session) {
      const caller = createClient(SUPABASE_URL, PUBLISHABLE, {
        ...base,
        global: { headers: { Authorization: `Bearer ${session.access_token}` } },
      });
      const { data: level } = await caller.rpc("current_member_level");
      check("I4 the session resolves an ACTIVE roster member", level === "admin" || level === "member", String(level));
      const { data: perms } = await caller.rpc("current_member_permissions");
      check(
        "I5 the session carries that member's permissions",
        !!perms && typeof perms === "object" && Object.keys(perms).length > 0,
        JSON.stringify(perms),
      );
      const { data: platform, error: platformErr } = await caller.rpc("access_level_for_path", { p_path: "/dashboard" });
      check(
        "I6 the same session gets NO platform (Super Admin) access",
        !platformErr && platform === "none",
        platformErr?.message ?? String(platform),
      );
    }

    const { data: saAfter } = await svc.from("super_admin_users").select("id, auth_user_id");
    check(
      "I7 super_admin_users bindings are untouched",
      JSON.stringify(saAfter ?? []) === JSON.stringify(saBefore ?? []),
    );
  }
} catch (err) {
  console.error("aborted: " + (err instanceof Error ? err.message : err));
  failed++;
}

await wipe(ADMIN);
console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
