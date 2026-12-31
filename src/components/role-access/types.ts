import type { PermissionLevel } from "@/types/items";
import { ALL_PAGES, PERMISSION_GROUPS as PAGE_GROUPS } from "@/lib/page-access";

export type { PermissionLevel };

export interface PermissionGroupData {
  title: string;
  pages: string[];
}

/**
 * Page-access groups shown in Role & Access.
 *
 * The pages themselves live in `@/lib/page-access` (`PERMISSION_GROUPS`), so the
 * sidebar, the `(app)` route guard and this screen all read the same list — a
 * page known to only one of them would be either unreachable or unguarded.
 * This file only reshapes it for the pickers.
 */
export const PERMISSION_GROUPS: PermissionGroupData[] = PAGE_GROUPS.map((group) => ({
  title: group.title,
  pages: group.pages.map((page) => page.name),
}));

export { ALL_PAGES };

export const PERMISSION_LEVELS: { value: PermissionLevel; label: string }[] = [
  { value: "none", label: "None" },
  { value: "view", label: "View" },
  { value: "edit", label: "Edit" },
  { value: "manager", label: "Manager" },
];

export function createEmptyPermissions(): Record<string, PermissionLevel> {
  const perms: Record<string, PermissionLevel> = {};
  ALL_PAGES.forEach((p) => {
    perms[p] = "none";
  });
  return perms;
}

export function countEnabled(
  permissions: Record<string, PermissionLevel>,
  pages: string[]
): number {
  return pages.filter((p) => permissions[p] !== "none").length;
}
