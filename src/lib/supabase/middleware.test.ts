import assert from "node:assert";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isPublicPath } from "./public-paths.ts";

// ---------------------------------------------------------------------------
// P0.1 regression — public-path semantics are EXACT leaf matches only.
// A public prefix must never open a namespace (e.g. /api/user-app/tabs/*) to
// unauthenticated callers.
// ---------------------------------------------------------------------------
assert.equal(isPublicPath("/login"), true);
assert.equal(isPublicPath("/api/auth/send-sms"), false); // route removed (P0.2) — no public hook surface
assert.equal(isPublicPath("/api/auth/turnstile"), true);
assert.equal(isPublicPath("/api/user-app/headings"), true);
assert.equal(isPublicPath("/api/user-app/tabs"), true); // GET collection stays public (read-only)
assert.equal(isPublicPath("/api/old-app/banners"), true);
assert.equal(isPublicPath("/api/old-app/home-banners"), true);
assert.equal(isPublicPath("/api/old-app/profile"), true);
assert.equal(isPublicPath("/api/payments/phonepe/webhook"), true);

// Non-public pages/namespaces.
assert.equal(isPublicPath("/dashboard"), false);
assert.equal(isPublicPath("/api/user-app/tabs/abc"), false); // former mutation namespace is now gated
assert.equal(isPublicPath("/api/user-app/tabs/reorder"), false);
assert.equal(isPublicPath("/api/user-app/headings/x"), false);
assert.equal(isPublicPath("/api/old-app/banners/x"), false);

// ---------------------------------------------------------------------------
// P0.1 regression — the unauthenticated tab-mutation routes are gone:
// `tabs/[id]` (PATCH/DELETE) and `tabs/reorder` (PATCH). The read-only
// collection route (GET) must remain for the customer app.
// ---------------------------------------------------------------------------
const tabsApiDir = fileURLToPath(new URL("../../app/api/user-app/tabs/", import.meta.url));
assert.equal(
  existsSync(`${tabsApiDir}[id]/route.ts`),
  false,
  "tabs/[id] PATCH/DELETE route must not exist (unauthenticated mutation surface)",
);
assert.equal(
  existsSync(`${tabsApiDir}reorder/route.ts`),
  false,
  "tabs/reorder PATCH route must not exist (unauthenticated mutation surface)",
);
assert.equal(
  existsSync(`${tabsApiDir}route.ts`),
  true,
  "tabs GET collection route must remain (public read for the customer app)",
);

// ---------------------------------------------------------------------------
// P0.2 regression — the legacy Supabase "Send SMS Hook" endpoint is gone.
// It read a Renflair API key from env (violating the Vault-only rule if ever
// used), logged raw provider responses, and accepted unauthenticated POSTs
// when the optional hook secret was unset. The intended flow uses the custom
// Renflair login actions + Vault RPCs (phone provider stays disabled).
// ---------------------------------------------------------------------------
const sendSmsRoute = fileURLToPath(
  new URL("../../app/api/auth/send-sms/route.ts", import.meta.url),
);
assert.equal(
  existsSync(sendSmsRoute),
  false,
  "api/auth/send-sms route must not exist (legacy env-key SMS hook)",
);
