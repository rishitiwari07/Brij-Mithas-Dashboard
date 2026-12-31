// Client-bundle secret regression test.
//
// Reads the local server environment (values are never printed) and verifies
// that no private value is present in code a client can download: the Next.js
// static bundles and public assets. Skips cleanly when a build/preview has not
// been produced, and is intentionally read-only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RD_ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "..");
const ENV_FILE = join(RD_ROOT, ".env.local");
const CLIENT_ROOTS = [
  join(RD_ROOT, ".next", "static"),
  join(RD_ROOT, ".next", "dev", "static"),
  join(RD_ROOT, "public"),
];

function envValues(): Array<{ key: string; value: string }> {
  if (!existsSync(ENV_FILE)) return [];
  const out: Array<{ key: string; value: string }> = [];
  for (const line of readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const key = m[1];
    const value = m[2].trim().replace(/^["']|["']$/g, "");
    if (value.length < 12) continue;
    if (key.startsWith("NEXT_PUBLIC_")) continue; // publishable by design
    if (/^(SUPABASE_URL|R2_ENDPOINT|R2_PUBLIC_URL|OTP_DELIVERY_ENABLED)$/.test(key)) continue;
    out.push({ key, value });
  }
  return out;
}

function clientFiles(): string[] {
  const files: string[] = [];
  const walk = (dir: string) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else files.push(full);
    }
  };
  for (const root of CLIENT_ROOTS) walk(root);
  return files;
}

test("no server credential appears in client-delivered code", (t) => {
  const files = clientFiles();
  if (files.length === 0) {
    t.skip("no .next build or public assets present; run after `next build` for bundle coverage");
    return;
  }
  const secrets = envValues();
  if (secrets.length === 0) {
    t.skip("no local .env.local private values to check");
    return;
  }

  const leaks: string[] = [];
  const contents = files.map((file) => {
    try {
      return { file, text: readFileSync(file, "utf8") };
    } catch {
      return { file, text: "" };
    }
  });

  for (const { key, value } of secrets) {
    for (const { file, text } of contents) {
      if (text.includes(value)) leaks.push(`${key} in ${file.replace(RD_ROOT, ".")}`);
    }
  }

  assert.deepEqual(leaks, [], `private values found in client-delivered files: ${leaks.join(", ")}`);
});

test("client source contains no new-format secret key literal", () => {
  const files = clientFiles().filter((f) => !/\.map$/.test(f));
  if (files.length === 0) return;
  for (const file of files) {
    let text = "";
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    // The Supabase SDK legitimately contains the bare prefix as a constant;
    // require 30+ trailing characters so only a real key matches.
    assert.doesNotMatch(
      text,
      /sb_secret_[A-Za-z0-9_-]{30,}/,
      `${file.replace(RD_ROOT, ".")} contains a secret Supabase key`,
    );
  }
});
