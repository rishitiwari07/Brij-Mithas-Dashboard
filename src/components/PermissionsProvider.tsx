"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  canEditPage,
  canViewPage,
  isPageManager,
  pageForPath,
  pageLevel,
  type PagePermissions,
} from "@/lib/page-access";
import type { PermissionLevel } from "@/types/items";

/**
 * The signed-in member's page levels (`page → none | view | edit | manager`),
 * handed to client components so the sidebar can hide what the server will
 * refuse to render anyway.
 *
 * The value comes from the database (`current_member_permissions()`), never from
 * the client: the `(app)` route guard reads it on the server and passes it down.
 * `undefined` in the context means "no provider above me" — that is different
 * from a loaded-but-empty map, so the two cannot be confused.
 */
const PermissionsContext = createContext<PagePermissions | undefined>(undefined);

export function PermissionsProvider({
  permissions,
  children,
}: {
  permissions: PagePermissions;
  children: React.ReactNode;
}) {
  return (
    <PermissionsContext.Provider value={permissions}>
      {children}
    </PermissionsContext.Provider>
  );
}

/**
 * Page levels for the current user.
 *
 * Returns the server-provided value when a `PermissionsProvider` is above (the
 * normal case — no request, no flash), and otherwise fetches them once itself.
 * `null` means "not known yet", so callers should render nothing privileged.
 */
export function usePagePermissions(): PagePermissions | null {
  const fromProvider = useContext(PermissionsContext);
  const [fetched, setFetched] = useState<PagePermissions | null>(null);

  useEffect(() => {
    if (fromProvider !== undefined) return;

    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const { data } = await supabase.rpc("current_member_permissions");
      if (!cancelled) setFetched((data as PagePermissions) ?? {});
    })();

    return () => {
      cancelled = true;
    };
  }, [fromProvider]);

  return fromProvider ?? fetched;
}

/**
 * What may the current user do **on this page**?
 *
 * The page comes from the URL (see `pageForPath`), so a control can ask for the
 * level it needs without the page threading a prop through every layer. A
 * `view`-only member gets `canEdit: false`, and the control hides or disables
 * itself; the server action refuses the write too, so this is only the visible
 * half of the rule.
 *
 * Pass `forPage` when a control does not belong to the page it sits on — cash
 * settlements opened from the Riders screen are `Settlements` work, so they ask
 * with `usePageAccess("Settlements")`.
 */
export function usePageAccess(forPage?: string): {
  page: string | undefined;
  level: PermissionLevel;
  canView: boolean;
  canEdit: boolean;
  isManager: boolean;
} {
  const permissions = usePagePermissions();
  const pathname = usePathname();
  const currentPage = pageForPath(pathname);
  const name = forPage || currentPage?.name || "";

  return {
    page: name || undefined,
    level: pageLevel(permissions, name),
    canView: canViewPage(permissions, name),
    canEdit: canEditPage(permissions, name),
    isManager: isPageManager(permissions, name),
  };
}
