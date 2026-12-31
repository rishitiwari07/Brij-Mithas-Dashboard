import assert from "node:assert";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

/**
 * Authorization contract for the paginated lists: the row query and its
 * `count: "exact"` run under the same RLS policy, so an anonymous caller
 * cannot learn how many private rows exist. Uses the publishable key with no
 * session — the same tenant-isolation shape the authenticated dashboard
 * client inherits (its policies key off the session's restaurant).
 */
function loadEnvLocal(): Record<string, string> {
  const path = resolve(dirname(fileURLToPath(import.meta.url)), "../../.env.local");
  const out: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? loadEnvLocal().NEXT_PUBLIC_SUPABASE_URL;
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  loadEnvLocal().NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  console.log("list-authorization.test.ts: skipped — Supabase env not configured");
  process.exit(0);
}

const anon = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function assertInvisible(
  table: "orders" | "deliveries" | "items" | "coupons",
  filter: { column: string; value: boolean } | null
) {
  let query = anon.from(table).select("*", { count: "exact" }).range(0, 49);
  if (filter) query = query.eq(filter.column, filter.value);
  const { data, error, count } = await query;
  assert.equal(error, null, `${table}: list+count must not error (${error?.message})`);
  assert.equal(data?.length ?? 0, 0, `${table}: no rows may be visible`);
  assert.equal(count ?? 0, 0, `${table}: the exact count is RLS-scoped, same as the rows`);
}

// Orders and deliveries are private to their own customer/rider/staff session:
// an anonymous visitor sees zero rows and a zero count — a leaked count would
// still disclose order volume.
await assertInvisible("orders", null);
await assertInvisible("deliveries", null);

// Catalog tables ARE publicly readable, but only while active: inactive rows
// must be absent from both the rows and the count.
await assertInvisible("items", { column: "is_active", value: false });
await assertInvisible("coupons", { column: "is_active", value: false });

console.log("list-authorization.test.ts: all assertions passed");
