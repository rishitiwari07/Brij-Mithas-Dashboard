import type { PermissionLevel } from "@/types/items";

/**
 * The single source of truth for **pages** and the URLs that render them.
 *
 * A "page" is what Role & Access stores in `restaurant_admin_users.permissions`
 * (`page → none | view | edit | manager`); the database decides whether the
 * caller may enter it (`current_member_permissions()`), and this module is only
 * the mapping the UI needs:
 *
 *   * `Sidebar.tsx` filters its navigation with `canViewPage()`, so a member
 *     with `Items: none` never sees Items;
 *   * `app/(app)/layout.tsx` calls `pageForPath()` to block the page itself.
 *
 * Every page here must exist in the sidebar, and every sidebar entry must exist
 * here — otherwise the entry is treated as unmapped, which counts as *no
 * access* (deny by default).
 */
/**
 * Request header the middleware fills with the current path, so a server layout
 * — which cannot see the URL it is rendering — can find out which page it is
 * guarding. The middleware always overwrites it, so a client cannot fake it.
 */
export const PATHNAME_HEADER = "x-pathname";

export interface PageDef {
  /** Page key in `restaurant_admin_users.permissions` — must match the database exactly. */
  name: string;
  /** The URL that renders it. One page, one URL. */
  href: string;
}

export interface PermissionGroupDef {
  title: string;
  pages: PageDef[];
}

export const PERMISSION_GROUPS: PermissionGroupDef[] = [
  {
    title: "GENERAL",
    pages: [{ name: "Dashboard", href: "/dashboard" }],
  },
  {
    title: "BRIJ MITHAS",
    pages: [
      { name: "Reporting", href: "/reporting" },
      { name: "Orders", href: "/orders" },
      { name: "Customers", href: "/customers" },
      { name: "Items", href: "/items" },
      { name: "Menu", href: "/items/menu" },
      { name: "Coupons", href: "/offers" },
      { name: "Ratings", href: "/reviews" },
      { name: "Expenses", href: "/expenses" },
    ],
  },
  {
    title: "DELIVERY",
    pages: [
      { name: "Riders", href: "/delivery/riders" },
      { name: "Deliveries", href: "/delivery/deliveries" },
      { name: "Settlements", href: "/delivery/settlements" },
    ],
  },
  {
    title: "APPS",
    pages: [
      { name: "Rider App", href: "/apps/old-app" },
      { name: "User App", href: "/apps/user" },
    ],
  },
  {
    title: "ACCOUNT",
    pages: [
      { name: "SMS Wallet", href: "/sms-wallet" },
      { name: "Help & Support", href: "/support" },
      { name: "Delete Requests", href: "/delete-requests" },
      { name: "Role & Access", href: "/role-access" },
      { name: "Audit Logs", href: "/audit-logs" },
      { name: "Settings", href: "/settings" },
      { name: "Trash", href: "/trash" },
    ],
  },
];

/** Page keys, in nav order — the shape `restaurant_admin_users.permissions` must hold. */
export const ALL_PAGES: string[] = PERMISSION_GROUPS.flatMap((group) =>
  group.pages.map((page) => page.name)
);

/**
 * Account pages every signed-in member may open whatever their page levels.
 *
 * They render only the caller's own record — the restaurant and the member are
 * resolved server-side from the session (`current_restaurant_id()`), never from
 * the URL — so there is no other tenant's data a page level could gate. They
 * are deliberately NOT in `PERMISSION_GROUPS`: a permissions key that does not
 * exist yet counts as `none`, which would deny-by-default every member the one
 * screen that is theirs.
 */
export const SELF_SERVICE_HREFS = ["/profile"];

/** Is `pathname` one of the self-service account pages above? */
export function isSelfServicePath(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return SELF_SERVICE_HREFS.includes(path);
}

export const PAGES: PageDef[] = PERMISSION_GROUPS.flatMap((group) => group.pages);

/** Page levels for the signed-in member, as returned by the database. */
export type PagePermissions = Record<string, PermissionLevel>;

/** Higher means more access; `none` is the floor. */
export const LEVEL_RANK: Record<PermissionLevel, number> = {
  none: 0,
  view: 1,
  edit: 2,
  manager: 3,
};

/**
 * Screens that live at their own URL but are gated by an existing page's
 * permission: they are separate views of one module, not a new permission key.
 */

/**
 * The page key the database holds for the current URL, or `undefined` when the
 * URL is not a module page (there is exactly one URL per page). A deeper path
 * belongs to the longest matching page, so `/items/123` counts as Items while
 * `/items/menu` stays Menu.
 */
export function pageForPath(pathname: string): PageDef | undefined {
  const raw = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const path = raw;

  let match: PageDef | undefined;
  for (const page of PAGES) {
    const isMatch = path === page.href || path.startsWith(`${page.href}/`);
    if (isMatch && (!match || page.href.length > match.href.length)) {
      match = page;
    }
  }
  return match;
}

/** The member's level on a page. A missing key counts as `none`. */
export function pageLevel(
  permissions: PagePermissions | null | undefined,
  page: string
): PermissionLevel {
  const level = permissions?.[page];
  return level && level in LEVEL_RANK ? level : "none";
}

/** May the member open the page at all? (`view` or better.) */
export function canViewPage(
  permissions: PagePermissions | null | undefined,
  page: string
): boolean {
  return LEVEL_RANK[pageLevel(permissions, page)] >= LEVEL_RANK.view;
}

/** May the member change data on the page? (`edit` or `manager`.) */
export function canEditPage(
  permissions: PagePermissions | null | undefined,
  page: string
): boolean {
  return LEVEL_RANK[pageLevel(permissions, page)] >= LEVEL_RANK.edit;
}

/** Does the member hold `manager` on this page? */
export function isPageManager(
  permissions: PagePermissions | null | undefined,
  page: string
): boolean {
  return pageLevel(permissions, page) === "manager";
}

/** The first page this member may open, or `null` when they may open none. */
export function firstAccessibleHref(
  permissions: PagePermissions | null | undefined
): string | null {
  return PAGES.find((page) => canViewPage(permissions, page.name))?.href ?? null;
}
