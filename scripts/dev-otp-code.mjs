// DEV ONLY - recovers the 6-digit code for a local Restaurant Dashboard OTP
// challenge so the verification path can be exercised while
// OTP_DELIVERY_ENABLED=false and no SMS leaves the system. Nothing is sent,
// nothing is bypassed: it just re-derives the code from otp_hash
// (sha256("<id>:<code>")) using the same service-role access the server
// already has, then you still verify through the real UI/server action.
//
// Refuses to run when NODE_ENV=production. Never imported by the app, never
// bundled, never reachable from the browser.
//
// Usage: node scripts/dev-otp-code.mjs [challenge-id]
//   (no id -> newest challenge)

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const fail = (msg) => {
  console.error(msg);
  process.exitCode = 1;
};

async function main() {
  if (process.env.NODE_ENV === "production") return fail("refusing to run with NODE_ENV=production");

  // Same file Next.js loads - this script does not run through Next.
  try {
    const env = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
    for (const line of env.split(/\r?\n/)) {
      const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
    }
  } catch {
    // No .env.local - fall back to whatever is already in the environment.
  }

  const { NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  if (!NEXT_PUBLIC_SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    return fail("missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY");
  }

  const supabase = createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const wanted = process.argv[2];
  const fields =
    "id, purpose, method, destination_masked, otp_hash, expires_at, attempts, used_at, superseded_at, created_at";
  const query = supabase
    .from("restaurant_otp_challenges")
    .select(fields)
    .order("created_at", { ascending: false })
    .limit(1);
  const { data, error } = wanted
    ? await supabase.from("restaurant_otp_challenges").select(fields).eq("id", wanted).maybeSingle()
    : await query.maybeSingle();
  if (error || !data) return fail(error?.message ?? "challenge not found");

  const id = String(data.id);
  const hash = String(data.otp_hash);
  const expired = new Date(data.expires_at).getTime() <= Date.now();
  console.log(`challenge ${id}`);
  console.log(`  purpose  ${data.purpose} (${data.method} -> ${data.destination_masked})`);
  console.log(`  created  ${data.created_at}`);
  console.log(`  expires  ${data.expires_at}${expired ? "  [EXPIRED]" : ""}`);
  console.log(`  attempts ${data.attempts}${data.used_at ? "  [USED]" : ""}${data.superseded_at ? "  [SUPERSEDED]" : ""}`);

  for (let i = 0; i < 1_000_000; i++) {
    const candidate = String(i).padStart(6, "0");
    if (createHash("sha256").update(`${id}:${candidate}`).digest("hex") === hash) {
      console.log(`  code     ${candidate}`);
      return;
    }
  }
  fail("no matching 6-digit code (hash was not produced by this scheme)");
}

await main();
