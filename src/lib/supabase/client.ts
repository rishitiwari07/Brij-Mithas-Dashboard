import { createBrowserClient } from "@supabase/ssr";
import { authCookieName, SESSION_COOKIE_MAX_AGE } from "./cookie";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { cookieOptions: { name: authCookieName(), maxAge: SESSION_COOKIE_MAX_AGE } }
  );
}
