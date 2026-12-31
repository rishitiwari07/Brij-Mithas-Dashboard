/**
 * Copy shared by every access gate — the middleware bounce, the `(app)` server
 * layout, the post-OTP check and the client-side home screen.
 *
 * Kept in a plain module (no `"use client"`) on purpose: `app/login/page.tsx`
 * is a Server Component and importing a value out of a client module would hand
 * it a client reference instead of the string.
 */
export const NOT_AUTHORISED_MESSAGE =
  "This account is not authorised for the dashboard. Please ask the admin to enable access.";
