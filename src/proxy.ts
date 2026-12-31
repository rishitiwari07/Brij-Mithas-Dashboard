import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    // Never gate a request that names a file — same rule as super-admin's
    // middleware. The old image-extension allowlist missed .avif, so the hero
    // background was bounced to /login and never loaded.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.[A-Za-z0-9]+$).*)",
  ],
};
