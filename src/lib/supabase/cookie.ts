/**
 * The Restaurant Dashboard's Supabase auth cookie name.
 *
 * Both web apps point at the SAME Supabase project, so @supabase/ssr's default
 * name (`sb-<project-ref>-auth-token`) is identical in both — and browsers do
 * not isolate cookies by port, so localhost:3000 (Super Admin) and
 * localhost:3001 share one cookie jar. The shared name let a Restaurant
 * Dashboard login overwrite the Super Admin session cookie (and `/` then
 * signed that foreign session out as "not a member"), 403ing the Super Admin.
 * Each app keeps its own cookie so `super_admin_users` and
 * `restaurant_admin_users` sessions never collide on one host.
 */
export function authCookieName(): string {
  const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname;
  return `sb-${host.split(".")[0]}-auth-token-rd`;
}

/**
 * Auth cookie lifetime: 90 days, sliding (rewritten on every middleware
 * refresh). The session survives browser restarts; the user is only signed
 * out by pressing Logout — or by Supabase invalidating the refresh token.
 */
export const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 90;
