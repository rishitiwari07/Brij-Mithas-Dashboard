import { createClient } from "@/lib/supabase/server";
import { LEVEL_RANK, pageLevel, type PagePermissions } from "@/lib/page-access";
import type { PermissionLevel } from "@/types/items";

/**
 * Server-side page permission checks for server actions.
 *
 * The database owns the answer (`current_member_permissions()`), and this module
 * is where a write is refused: a `view`-only member cannot reach a mutation even
 * by calling the action directly, no matter what the UI showed them. The UI
 * hides the same controls through `usePageAccess()` — that is convenience, this
 * is the rule.
 *
 * Scope worth knowing: RLS on the data tables still only asks `is_staff()`
 * ("is an active member"), so a member holding a session token could still write
 * through the REST API directly. Locking that down needs a per-page policy on
 * each table (see §9 #15 in `agent.md`).
 */
export async function currentPagePermissions(): Promise<PagePermissions> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_member_permissions");
  return (data ?? {}) as PagePermissions;
}

/** Throws unless the caller's level on `page` is at least `minimum`. */
export async function requirePageLevel(
  page: string,
  minimum: PermissionLevel = "edit"
): Promise<void> {
  const permissions = await currentPagePermissions();

  if (LEVEL_RANK[pageLevel(permissions, page)] >= LEVEL_RANK[minimum]) return;

  throw new Error(
    minimum === "manager"
      ? `Only a manager can change ${page}.`
      : `You only have view access to ${page}. Ask a manager for edit access.`
  );
}

/** Writes on a page need `edit`. */
export async function requirePageEdit(page: string): Promise<void> {
  return requirePageLevel(page, "edit");
}

/** Team management and similar page-scoped admin work needs `manager`. */
export async function requirePageManager(page: string): Promise<void> {
  return requirePageLevel(page, "manager");
}
