// Security remediation sanity tests (R-01..R-05): pure file-level checks that
// the remediation artifacts exist, contain the required enforcement, and do
// not contain forbidden patterns. Runtime RLS behavior requires staging DB
// execution and is reported separately.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RD_ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "..");
const MIG_DIR = join(RD_ROOT, "..", "..", "supabase", "migrations");

const read = (name: string) => readFileSync(join(MIG_DIR, name), "utf8");

test("R-01: migration privatizes legacy buckets and drops public object policies", () => {
  const sql = read("20261107000001_storage_private_and_public_catalog_lockdown.sql");
  assert.match(sql, /update storage\.buckets\s+set public = false/i);
  assert.match(sql, /drop policy if exists "profile images read" on storage\.objects/i);
  assert.match(sql, /drop policy if exists "support images read" on storage\.objects/i);
  assert.match(sql, /drop policy if exists "profile images upload" on storage\.objects/i);
  assert.match(sql, /drop policy if exists "support images upload" on storage\.objects/i);
});

test("R-01: public catalog column lockdown present", () => {
  const sql = read("20261107000001_storage_private_and_public_catalog_lockdown.sql");
  for (const table of ["items", "menu_categories", "coupons", "rider_login_banners", "rider_home_banners"]) {
    assert.match(sql, new RegExp(`revoke select \\([^)]*\\)\\s+on public\\.${table} from anon`));
  }
});

test("R-02: page-level helpers created and tenant policies rewritten", () => {
  const sql = read("20261107000002_tenant_rls_page_permissions.sql");
  assert.match(sql, /create or replace function private\.page_level/i);
  assert.match(sql, /create or replace function private\.can_edit_page/i);
  assert.match(sql, /create or replace function private\.can_manage_page/i);
  const alters = (sql.match(/\bALTER POLICY\b/gi) ?? []).length;
  assert.ok(alters >= 40, `expected >=40 ALTER POLICY statements, got ${alters}`);
  assert.ok(!/USING \(true\)|WITH CHECK \(true\)/i.test(sql), "no broad true policies");
  assert.ok(!/GRANT[^;]*TO anon/i.test(sql), "no anon grants added");
});

test("R-03: realtime subscriptions carry explicit restaurant filter", () => {
  const orders = readFileSync(join(RD_ROOT, "src", "app", "(app)", "orders", "page.tsx"), "utf8");
  const del = readFileSync(join(RD_ROOT, "src", "app", "(app)", "delete-requests", "page.tsx"), "utf8");
  const alerts = readFileSync(join(RD_ROOT, "src", "components", "OrderAlertsProvider.tsx"), "utf8");
  for (const src of [orders, del, alerts]) {
    assert.match(src, /filter: `restaurant_id=eq\.\$\{rid\}`/);
    assert.match(src, /current_restaurant_id/);
  }
});

test("R-04: unauthenticated tabs POST removed; GET preserved", () => {
  const route = readFileSync(join(RD_ROOT, "src", "app", "api", "user-app", "tabs", "route.ts"), "utf8");
  assert.doesNotMatch(route, /export async function POST/);
  assert.match(route, /export async function GET/);
});

test("R-05: deterministic tenant resolution migration present", () => {
  const sql = read("20261107000003_tenant_resolution_deterministic.sql");
  assert.match(sql, /create or replace function private\.current_tenant_id\(\)/i);
  assert.match(sql, /order by r\.created_at, r\.id/i);
  assert.match(
    sql,
    new RegExp("restaurant_id[\\s\\S]*auth\\.jwt\\(\\) ->> 'restaurant_id'"),
  );
});
