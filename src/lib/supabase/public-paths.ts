/**
 * Routes that stay reachable without a session. Everything else is gated by
 * the middleware, so a page can never be opened by URL alone.
 *
 * Matching is EXACT on purpose: a public prefix must never open a namespace
 * (e.g. `/api/user-app/tabs/*`) to unauthenticated callers. Every entry below
 * is a leaf endpoint; sub-paths are gated and must self-authorize.
 */
export const PUBLIC_PATHS = [
  "/login",
  // Turnstile check for the login screen — runs before any session exists.
  "/api/auth/turnstile",
  "/api/user-app/headings",
  "/api/user-app/tabs",
  "/api/old-app/banners",
  "/api/old-app/home-banners",
  "/api/old-app/profile",
  // PhonePe server-to-server webhook: no session exists on this call. It
  // authenticates itself (PhonePe SHA/HMAC header) and credits the wallet only
  // after a server-side status check, so it must not be bounced to /login.
  "/api/payments/phonepe/webhook",
];

export function isPublicPath(pathname: string) {
  return PUBLIC_PATHS.includes(pathname);
}
