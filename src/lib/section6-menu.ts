/**
 * Section 6 — the vertical product sections below Section 5 in the User App
 * home feed.
 *
 * Every menu (category) gets its own section. The dashboard controls:
 *  - the order of the sections (drag),
 *  - how many of that menu's active products each section shows,
 *  - whether the section is visible in the customer app,
 *  - per-product badge overrides (like Section 2's cards): a badge text and
 *    tone per product, stored here only — the product record is never touched.
 *
 * The customer app fetches each menu's products directly from `items`; a
 * deleted menu (or one with no active products) simply renders nothing.
 */

export const SECTION6_MENU_SETTINGS_KEY = "user_app_section_6_menu";

/** Per-menu product count bounds (the app lists them in a 2-column grid). */
export const SECTION6_PRODUCT_COUNT_MIN = 1;
export const SECTION6_PRODUCT_COUNT_MAX = 50;

/** Count used for a menu that has no saved count yet. */
export const SECTION6_DEFAULT_PRODUCT_COUNT = 5;

/** Safety cap on how many menu sections one home feed can carry. */
export const SECTION6_MAX_MENUS = 100;

/** Safety cap on per-product badge overrides inside one menu. */
export const SECTION6_MAX_BADGES_PER_MENU = 50;

/** Default badge text for a product override. */
export const SECTION6_DEFAULT_BADGE_TEXT = "Bestseller";

/**
 * Badge tones offered by the Section 6 product editor. They reuse the same
 * tint family as Section 2's badges (the customer card maps each tone to a
 * translucent pill), plus the shared dark/light/brand tones from Product Cards.
 */
export const SECTION6_BADGE_TONES = [
  "dark",
  "light",
  "brand",
  "mint",
  "lavender",
  "sky",
  "peach",
  "cream",
] as const;

export type Section6BadgeTone = (typeof SECTION6_BADGE_TONES)[number];

/** Badge presets offered by the editor (text only — never a product field). */
export const SECTION6_BADGE_PRESETS = [
  "Bestseller",
  "New Arrival",
  "Top Choice",
  "Special",
  "Popular",
  "Trending",
  "Recommended",
  "Chef's Pick",
  "Must Try",
  "Limited Time",
  "Fan Favourite",
  "Value Pick",
] as const;

/** Per-product badge override inside one menu section. */
export interface Section6ProductBadge {
  /** The product id (`items.id`). */
  itemId: string;
  /** Hidden badges keep the override but render nothing in the app. */
  badgeEnabled: boolean;
  badgeText: string;
  badgeTone: Section6BadgeTone;
}

export interface Section6MenuEntry {
  /** The menu category id (`menu_categories.id`). */
  categoryId: string;
  /** Category name cached for the app header (refreshed on save). */
  categoryName: string;
  /** How many of the category's active products to list. */
  productCount: number;
  /** Hidden menus stay saved but render nothing in the app. */
  visible: boolean;
  /** Optional per-product badge overrides (one per product id). */
  products: Section6ProductBadge[];
  /**
   * Home-screen tabs this menu appears on. Empty = unassigned, so the menu
   * shows on every tab (legacy behaviour). Assigned menus render only on the
   * listed tabs.
   */
  tabIds: string[];
}

export interface Section6MenuConfig {
  version: 3;
  /** Display order of the menu sections in the customer app. */
  menus: Section6MenuEntry[];
}

export function emptySection6MenuConfig(): Section6MenuConfig {
  return { version: 3, menus: [] };
}

/**
 * Clamps a product count to 1..[max], never above the global maximum. A
 * missing/non-numeric value falls back to the default count.
 */
export function clampProductCount(
  value: unknown,
  max: number = SECTION6_PRODUCT_COUNT_MAX
): number {
  const upper = Math.max(
    SECTION6_PRODUCT_COUNT_MIN,
    Math.min(
      SECTION6_PRODUCT_COUNT_MAX,
      Number.isFinite(max) ? Math.floor(max) : SECTION6_PRODUCT_COUNT_MAX
    )
  );
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return Math.min(SECTION6_DEFAULT_PRODUCT_COUNT, upper);
  }
  return Math.min(upper, Math.max(SECTION6_PRODUCT_COUNT_MIN, Math.round(value)));
}

function parseBadge(value: unknown): Section6ProductBadge | null {
  if (!value || typeof value !== "object") return null;
  const obj = value as Record<string, unknown>;
  const itemId = typeof obj.itemId === "string" ? obj.itemId.trim() : "";
  if (!itemId) return null;
  const tone =
    typeof obj.badgeTone === "string" &&
    SECTION6_BADGE_TONES.includes(obj.badgeTone as Section6BadgeTone)
      ? (obj.badgeTone as Section6BadgeTone)
      : "dark";
  return {
    itemId,
    // Missing flag = enabled, so older payloads keep showing the badge.
    badgeEnabled: obj.badgeEnabled !== false,
    badgeText:
      typeof obj.badgeText === "string" && obj.badgeText.trim()
        ? obj.badgeText.trim().slice(0, 24)
        : SECTION6_DEFAULT_BADGE_TEXT,
    badgeTone: tone,
  };
}

function parseEntry(value: unknown): Section6MenuEntry | null {
  if (!value || typeof value !== "object") return null;
  const obj = value as Record<string, unknown>;
  const categoryId =
    typeof obj.categoryId === "string" ? obj.categoryId.trim() : "";
  if (!categoryId) return null;

  const products: Section6ProductBadge[] = [];
  const seen = new Set<string>();
  const rawProducts = Array.isArray(obj.products) ? obj.products : [];
  for (const raw of rawProducts) {
    if (products.length >= SECTION6_MAX_BADGES_PER_MENU) break;
    const badge = parseBadge(raw);
    if (!badge || seen.has(badge.itemId)) continue;
    seen.add(badge.itemId);
    products.push(badge);
  }

  const tabIds: string[] = [];
  const seenTabs = new Set<string>();
  const rawTabs = Array.isArray(obj.tabIds) ? obj.tabIds : [];
  for (const raw of rawTabs) {
    if (typeof raw !== "string") continue;
    const id = raw.trim();
    if (!id || seenTabs.has(id)) continue;
    seenTabs.add(id);
    tabIds.push(id);
  }

  return {
    categoryId,
    categoryName:
      typeof obj.categoryName === "string" ? obj.categoryName.trim() : "",
    productCount: clampProductCount(obj.productCount),
    // Missing flag = visible, so older payloads keep rendering.
    visible: obj.visible !== false,
    products,
    tabIds,
  };
}

/**
 * Tolerant reader. Accepts the v3 `{ menus: [...] }` shape (with per-product
 * badges), the v2 multi-menu shape, and the legacy v1 single-menu
 * `{ categoryId, categoryName, productCount }` shape (one menu). Duplicate
 * categories keep their first position, ids are trimmed, and the list is
 * capped at [SECTION6_MAX_MENUS].
 */
export function normalizeSection6MenuConfig(value: unknown): Section6MenuConfig {
  const menus: Section6MenuEntry[] = [];
  const seen = new Set<string>();

  const push = (entry: Section6MenuEntry | null) => {
    if (!entry || seen.has(entry.categoryId)) return;
    if (menus.length >= SECTION6_MAX_MENUS) return;
    seen.add(entry.categoryId);
    menus.push(entry);
  };

  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (Array.isArray(obj.menus)) {
      for (const entry of obj.menus) push(parseEntry(entry));
    } else {
      // Legacy single-menu config written before multi-menu support.
      push(parseEntry(obj));
    }
  }

  return { version: 3, menus };
}

/**
 * Merges the saved order with the live menu:
 *  - saved menus keep their order, hidden flag, (clamped) count and badge
 *    overrides,
 *  - categories that no longer exist are dropped,
 *  - new categories are appended as visible with the default count, so a menu
 *    added after the last save still appears in the app.
 */
export function mergeSection6Menus(
  config: Section6MenuConfig,
  categories: ReadonlyArray<{ id: string; name: string }>,
  activeCounts: Readonly<Record<string, number>>
): Section6MenuConfig {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const menus: Section6MenuEntry[] = [];

  const activeOf = (id: string) => Math.max(0, Math.floor(activeCounts[id] ?? 0));

  for (const entry of config.menus) {
    const category = byId.get(entry.categoryId);
    if (!category || seen.has(category.id)) continue;
    seen.add(category.id);
    menus.push({
      categoryId: category.id,
      categoryName: category.name || entry.categoryName,
      productCount: clampProductCount(
        entry.productCount,
        Math.max(1, activeOf(category.id))
      ),
      visible: entry.visible,
      products: entry.products.slice(0, SECTION6_MAX_BADGES_PER_MENU),
      tabIds: entry.tabIds.slice(),
    });
  }

  for (const category of categories) {
    if (seen.has(category.id)) continue;
    seen.add(category.id);
    const active = activeOf(category.id);
    menus.push({
      categoryId: category.id,
      categoryName: category.name,
      productCount: Math.min(
        SECTION6_DEFAULT_PRODUCT_COUNT,
        Math.max(1, active)
      ),
      visible: true,
      products: [],
      tabIds: [],
    });
  }

  return { version: 3, menus: menus.slice(0, SECTION6_MAX_MENUS) };
}

/** True when the two configs carry the same menus in the same order. */
export function section6MenuConfigsEqual(
  a: Section6MenuConfig,
  b: Section6MenuConfig
): boolean {
  if (a.menus.length !== b.menus.length) return false;
  return a.menus.every((entry, index) => {
    const other = b.menus[index];
    if (
      entry.categoryId !== other.categoryId ||
      entry.categoryName !== other.categoryName ||
      entry.productCount !== other.productCount ||
      entry.visible !== other.visible ||
      entry.products.length !== other.products.length ||
      entry.tabIds.length !== other.tabIds.length
    ) {
      return false;
    }
    if (!entry.tabIds.every((tabId, tabIndex) => tabId === other.tabIds[tabIndex])) {
      return false;
    }
    return entry.products.every((badge, badgeIndex) => {
      const otherBadge = other.products[badgeIndex];
      return (
        badge.itemId === otherBadge.itemId &&
        badge.badgeEnabled === otherBadge.badgeEnabled &&
        badge.badgeText === otherBadge.badgeText &&
        badge.badgeTone === otherBadge.badgeTone
      );
    });
  });
}

/** Human summary used under the menu list on the dashboard page. */
export function section6Summary(config: Section6MenuConfig): string {
  const visible = config.menus.filter((m) => m.visible);
  const hidden = config.menus.length - visible.length;
  if (config.menus.length === 0) {
    return "No menus found — the section stays hidden in the customer app.";
  }
  if (visible.length === 0) {
    return "Every menu is hidden — the section stays hidden in the customer app.";
  }
  const names = visible.map((m) => m.categoryName || "Menu").join(", ");
  const hiddenNote =
    hidden > 0 ? ` ${hidden} menu${hidden === 1 ? " is" : "s are"} hidden.` : "";
  return `${visible.length} ${
    visible.length === 1 ? "menu" : "menus"
  } will appear below Section 5, in this order: ${names}.${hiddenNote}`;
}
