import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { canEnterDashboard } from "@/lib/access";
import {
  PATHNAME_HEADER,
  canViewPage,
  firstAccessibleHref,
  isSelfServicePath,
  pageForPath,
  type PagePermissions,
} from "@/lib/page-access";
import { PermissionsProvider } from "@/components/PermissionsProvider";
import OrderAlertsProvider from "@/components/OrderAlertsProvider";
import ProtectedLayoutClient from "./ProtectedLayoutClient";

/**
 * Guard for every module screen: `/dashboard`, `/items`, `/orders`, `/offers`,
 * `/reviews`, `/role-access`, `/reporting` and all three delivery
 * screens.
 *
 * Those pages live in the `(app)` route group purely so their URLs stay short —
 * the group name never appears in the address bar, `/items` renders
 * `app/(app)/items/page.tsx`. Next nests layouts, so this one file protects the
 * whole group: a page added to `app/(app)/` is guarded automatically, with
 * nothing to wire up.
 *
 * Three things are required, and they are not the same:
 *   1. a signed-in user (the middleware also enforces this for every route),
 *   2. an **active `public.restaurant_admin_users` row matching that user's auth email or
 *      phone** — the same condition the database enforces through `is_staff()`
 *      in each table's RLS policy, so the UI can never show a page whose data
 *      the API would refuse anyway, and
 *   3. **permission on this page** — the member's own level must be `view` or
 *      better. `none` sends them to the first page they *can* open, so
 *      `Items: none` cannot open `/items` even by typing the URL.
 *
 * The page is identified from the path the middleware put in `PATHNAME_HEADER`
 * (a server layout cannot read the URL itself). A path that is not in
 * `lib/page-access.ts` counts as no access, so a new page must be added to that
 * list — the same list the sidebar and the Role & Access screen read.
 */
export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  const [{ data: { user } }, requestHeaders] = await Promise.all([
    supabase.auth.getUser(),
    headers(),
  ]);

  if (!user) {
    redirect("/login");
  }

  // Two questions, one round trip: "is this caller a member?" and "what may they
  // open?" Both answers come from the database, never from the client.
  const [levelResult, permissionsResult] = await Promise.all([
    supabase.rpc("current_member_level"),
    supabase.rpc("current_member_permissions"),
  ]);

  // A failed RPC is a transient fault, not a membership verdict. Keep the
  // session and fall through to the client-side gate on `/` (which retries);
  // only a definitive "not a member" answer may bounce to login.
  if (levelResult.error) {
    redirect("/");
  }

  if (!canEnterDashboard(levelResult.data)) {
    redirect("/login?reason=unauthorised");
  }

  const permissions = (permissionsResult.data ?? {}) as PagePermissions;

  const pathname = requestHeaders.get(PATHNAME_HEADER);
  const page = pathname ? pageForPath(pathname) : undefined;

  // No header at all means the middleware did not run — a configuration
  // problem, not a visitor. Fall back to the membership check instead of
  // locking every member out of every page. Same for a permissions RPC error:
  // skip the page gate (RLS still protects the data) rather than bouncing.
  //
  // Self-service account pages (`/profile`) skip step 3 only: they render the
  // caller's own restaurant and member row, so a page level has nothing to gate
  // and a member with no module access would otherwise be locked out of their
  // own profile.
  if (
    !permissionsResult.error &&
    pathname &&
    !isSelfServicePath(pathname) &&
    !canViewPage(permissions, page?.name ?? "")
  ) {
    redirect(firstAccessibleHref(permissions) ?? "/login?reason=unauthorised");
  }

  return (
    <PermissionsProvider permissions={permissions}>
      <OrderAlertsProvider>
        <ProtectedLayoutClient>{children}</ProtectedLayoutClient>
      </OrderAlertsProvider>
    </PermissionsProvider>
  );
}
