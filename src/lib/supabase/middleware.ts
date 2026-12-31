import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { PATHNAME_HEADER } from "@/lib/page-access";
import { authCookieName, SESSION_COOKIE_MAX_AGE } from "./cookie";
import { isPublicPath } from "./public-paths";

/** Keeps the refreshed auth cookies when we redirect away from a request. */
function redirectTo(request: NextRequest, pathname: string, from: NextResponse) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  const response = NextResponse.redirect(url);
  from.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
  return response;
}

export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // A layout cannot see the URL it is rendering, but the `(app)` guard has to
  // know which page it is protecting. The middleware is the only writer of this
  // header — it always overwrites whatever the client sent, and its matcher
  // (see `proxy.ts`) covers every route except static assets.
  request.headers.set(PATHNAME_HEADER, pathname);

  let supabaseResponse = NextResponse.next({
    request: { headers: request.headers },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions: { name: authCookieName(), maxAge: SESSION_COOKIE_MAX_AGE },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request: { headers: request.headers },
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh the session — this is also the first auth gate: `getUser()` talks to
  // the Auth server, so an expired or forged cookie cannot get past it.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !isPublicPath(pathname)) {
    return redirectTo(request, "/login", supabaseResponse);
  }

  if (user && pathname === "/login") {
    return redirectTo(request, "/", supabaseResponse);
  }

  return supabaseResponse;
}
