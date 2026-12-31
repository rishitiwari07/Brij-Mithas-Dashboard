// Regression tests for the server-side security hardening.
//
// These are static invariants: they fail if a future change removes an
// authorization check, re-introduces a client-controlled upload type, weakens
// webhook replay protection, or exposes a secret through a public env var.
// Runtime behaviour (RLS, live gateway) is covered by
// infrastructure/scripts/security-tests.mjs and the payment probes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const RD_ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "..");
const REPO_ROOT = join(RD_ROOT, "..", "..");
const FUNCTIONS = join(REPO_ROOT, "infrastructure", "supabase", "functions");

const fn = (name: string) => readFileSync(join(FUNCTIONS, name, "index.ts"), "utf8");

test("destructive functions resolve and enforce the caller's tenant", () => {
  for (const name of ["rider-delete", "delete-user-account"]) {
    const src = fn(name);
    assert.match(src, /current_restaurant_id/, `${name} must resolve the tenant server-side`);
    assert.match(src, /restaurant_id/, `${name} must compare the row's restaurant_id`);
    assert.match(src, /Forbidden/, `${name} must refuse cross-tenant access`);
  }
});

test("destructive functions do not return internal database messages", () => {
  for (const name of ["rider-delete", "delete-user-account"]) {
    const src = fn(name);
    assert.doesNotMatch(
      src,
      /error:\s*(readErr|listErr|teamErr|delErr|completeErr)\.message/,
      `${name} leaks a provider/DB message to the browser`,
    );
    assert.doesNotMatch(
      src,
      /error:\s*`[^`]*\$\{(readErr|listErr|teamErr|delErr|completeErr|owns)\.message\}/,
      `${name} interpolates an internal message into the response`,
    );
  }
});

test("cashfree webhook rejects replayed deliveries and stores no PII", () => {
  const src = fn("cashfree-webhook");
  assert.match(src, /MAX_SKEW_SECONDS/);
  assert.match(src, /Stale webhook/);
  assert.match(src, /auditSnapshot\(/, "audit payload must be a whitelisted snapshot");
  assert.doesNotMatch(src, /payload:\s*event\b/, "raw provider payload must not be stored");
});

test("otp-intent bounds pre-auth OTP minting", () => {
  const src = fn("otp-intent");
  assert.match(src, /RATE_MAX_PER_IP/);
  assert.match(src, /rateLimited\(ipOf\(req\)\)/);
  assert.match(src, /PHONE_COOLDOWN_MS/);
  assert.match(src, /\b429\b/);
});

test("uploads verify the access token with the Auth server", () => {
  for (const name of ["upload-avatar", "upload-complaint-image"]) {
    const src = fn(name);
    assert.match(src, /auth\.getUser\(\)/, `${name} must verify the token server-side`);
    assert.doesNotMatch(src, /userIdFromJwt/, `${name} must not trust an unverified JWT payload`);
  }
  const del = fn("delete-user-account");
  assert.doesNotMatch(del, /function jwtSub/, "audit identity must come from a verified session");
  assert.match(del, /auth\.getUser\(\)/);
});

test("uploads store a canonical content type, never the client's MIME", () => {
  for (const name of ["upload-avatar", "upload-complaint-image", "customer-image-upload"]) {
    const src = fn(name);
    assert.match(src, /MIME_BY_EXT\[ext\]/, `${name} must derive the stored type from the validated extension`);
    assert.doesNotMatch(src, /ContentType:\s*file\.type/, `${name} trusts the client-declared MIME type`);
  }
});

test("no public environment variable names a private credential", () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) files.push(full);
    }
  };
  walk(join(RD_ROOT, "src"));

  const forbidden = /NEXT_PUBLIC_[A-Z0-9_]*(SECRET|SERVICE|PRIVATE|PASSWORD|ACCESS_KEY|CLIENT_SECRET)/;
  for (const file of files) {
    const src = readFileSync(file, "utf8");
    assert.doesNotMatch(
      src,
      forbidden,
      `${relative(RD_ROOT, file)} exposes a private credential through NEXT_PUBLIC_`,
    );
  }
});

test("service-role client is never imported by a client component", () => {
  const components: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) components.push(full);
    }
  };
  walk(join(RD_ROOT, "src"));

  for (const file of components) {
    const src = readFileSync(file, "utf8");
    if (!/^\s*["']use client["']/m.test(src)) continue;
    assert.doesNotMatch(
      src,
      /@\/lib\/supabase\/admin/,
      `${relative(RD_ROOT, file)} is a client component importing the service-role client`,
    );
  }
});
