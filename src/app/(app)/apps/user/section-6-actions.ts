"use server";

import { createClient } from "@/lib/supabase/server";
import { currentPagePermissions, requirePageEdit } from "@/lib/require-access";
import { canViewPage } from "@/lib/page-access";
import {
  SECTION6_MENU_SETTINGS_KEY,
  emptySection6MenuConfig,
  mergeSection6Menus,
  normalizeSection6MenuConfig,
  type Section6MenuConfig,
} from "@/lib/section6-menu";

const PAGE = "User App";

export interface Section6Category {
  id: string;
  name: string;
}

/** One active product inside a menu, used by the badge editor. */
export interface Section6Product {
  id: string;
  name: string;
  price: number;
  imageUrl: string;
}

/** A dashboard tab row (id + shown name), used by the per-menu tab chips. */
export interface Section6Tab {
  id: string;
  name: string;
}

async function requirePageView(): Promise<void> {
  const permissions = await currentPagePermissions();
  if (!canViewPage(permissions, PAGE)) {
    throw new Error("You do not have access to this page.");
  }
}

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" && data ? data : null;
}

/** This restaurant's saved Home Screen Tabs, in display order. */
async function loadTabs(restaurantId: string): Promise<Section6Tab[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("home_tabs")
      .select("id,name")
      .eq("restaurant_id", restaurantId)
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) return [];
    return (data ?? []).flatMap((row) => {
      const raw = row as Record<string, unknown>;
      const id = typeof raw.id === "string" ? raw.id.trim() : "";
      if (!id) return [];
      return [{ id, name: typeof raw.name === "string" ? raw.name : "" }];
    });
  } catch {
    return [];
  }
}

/**
 * Active menu categories in the same order as the customer app's Category
 * Rail: the saved Section 1 sequence first, then `sort_order`.
 */
async function loadRailCategories(
  restaurantId: string
): Promise<Section6Category[]> {
  try {
    const supabase = await createClient();
    const [{ data: rows, error }, { data: setting }] = await Promise.all([
      supabase
        .from("menu_categories")
        .select("id,name,sort_order,is_active")
        .eq("restaurant_id", restaurantId)
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .limit(200),
      supabase
        .from("app_settings")
        .select("value")
        .eq("restaurant_id", restaurantId)
        .eq("key", "user_app_section_1")
        .maybeSingle(),
    ]);

    if (error) {
      console.error("[SECTION 6] category read failed", error);
      return [];
    }

    const categories: Section6Category[] = (rows ?? []).flatMap((row) => {
      const raw = row as Record<string, unknown>;
      const id = typeof raw.id === "string" ? raw.id.trim() : "";
      if (!id) return [];
      return [{ id, name: typeof raw.name === "string" ? raw.name : "" }];
    });

    const sequence: string[] = [];
    const value = (setting as { value?: unknown } | null)?.value;
    if (value && typeof value === "object") {
      const rawSequence = (value as Record<string, unknown>).sequence;
      if (Array.isArray(rawSequence)) {
        for (const entry of rawSequence) {
          if (typeof entry === "string" && entry.trim()) {
            sequence.push(entry.trim());
          }
        }
      }
    }

    const byId = new Map(categories.map((category) => [category.id, category]));
    const ordered: Section6Category[] = [];
    const seen = new Set<string>();
    for (const id of sequence) {
      const category = byId.get(id);
      if (category && !seen.has(id)) {
        seen.add(id);
        ordered.push(category);
      }
    }
    for (const category of categories) {
      if (!seen.has(category.id)) {
        seen.add(category.id);
        ordered.push(category);
      }
    }
    return ordered;
  } catch {
    return [];
  }
}

/** Active product count per category id — the real max for each menu row. */
async function activeCountsByCategory(
  restaurantId: string
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("items")
      .select("category_id")
      .eq("restaurant_id", restaurantId)
      .eq("is_active", true);
    for (const row of data ?? []) {
      const categoryId =
        typeof (row as { category_id?: unknown }).category_id === "string"
          ? (row as { category_id: string }).category_id
          : "";
      if (!categoryId) continue;
      counts[categoryId] = (counts[categoryId] ?? 0) + 1;
    }
  } catch {
    // Counts are advisory; an empty map still lets the UI work.
  }
  return counts;
}

/** Active products per category id — the picker rows for the badge editor. */
async function loadMenuProducts(
  restaurantId: string
): Promise<Record<string, Section6Product[]>> {
  const grouped: Record<string, Section6Product[]> = {};
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("items")
      .select("id,name,price,images,category_id")
      .eq("restaurant_id", restaurantId)
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .limit(1000);
    for (const row of data ?? []) {
      const raw = row as Record<string, unknown>;
      const categoryId =
        typeof raw.category_id === "string" ? raw.category_id.trim() : "";
      const id = typeof raw.id === "string" ? raw.id.trim() : "";
      if (!categoryId || !id) continue;
      const images = Array.isArray(raw.images)
        ? (raw.images as unknown[])
        : [];
      let imageUrl = "";
      for (const image of images) {
        if (image && typeof image === "object") {
          const url = (image as { url?: unknown }).url;
          if (typeof url === "string" && url.trim()) {
            imageUrl = url.trim();
            break;
          }
        }
      }
      (grouped[categoryId] ??= []).push({
        id,
        name: typeof raw.name === "string" ? raw.name : "",
        price: typeof raw.price === "number" ? raw.price : 0,
        imageUrl,
      });
    }
  } catch {
    // Products are advisory; the badge editor just shows empty rows.
  }
  return grouped;
}

async function readSavedConfig(restaurantId: string): Promise<{
  config: Section6MenuConfig | null;
  hasSavedConfig: boolean;
}> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("app_settings")
      .select("value")
      .eq("restaurant_id", restaurantId)
      .eq("key", SECTION6_MENU_SETTINGS_KEY)
      .maybeSingle();
    if (error || !data) {
      return { config: null, hasSavedConfig: false };
    }
    return {
      config: normalizeSection6MenuConfig((data as { value?: unknown }).value),
      hasSavedConfig: true,
    };
  } catch {
    return { config: null, hasSavedConfig: false };
  }
}

export async function getSection6InitAction(): Promise<{
  ok: boolean;
  config?: Section6MenuConfig;
  hasSavedConfig?: boolean;
  categories?: Section6Category[];
  /** Active product count per category id (the per-menu maximum). */
  categoryCounts?: Record<string, number>;
  /** Active products per category id (the badge editor rows). */
  menuProducts?: Record<string, Section6Product[]>;
  /** Home Screen Tabs for the per-menu assignment chips. */
  tabs?: Section6Tab[];
  error?: string;
}> {
  try {
    await requirePageView();
  } catch (e) {
    return {
      ok: false,
      error:
        e instanceof Error
          ? e.message
          : "You do not have access to this page.",
    };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const [categories, categoryCounts, menuProducts, saved, tabs] =
    await Promise.all([
      loadRailCategories(restaurantId),
      activeCountsByCategory(restaurantId),
      loadMenuProducts(restaurantId),
      readSavedConfig(restaurantId),
      loadTabs(restaurantId),
    ]);

  // The returned config always covers every live menu: saved menus keep their
  // order/count/visibility and new categories are appended visible.
  const config = mergeSection6Menus(
    saved.config ?? emptySection6MenuConfig(),
    categories,
    categoryCounts
  );

  return {
    ok: true,
    config,
    hasSavedConfig: saved.hasSavedConfig,
    categories,
    categoryCounts,
    menuProducts,
    tabs,
  };
}

/**
 * Saves the ordered menu list. Unknown categories (deleted menus) are dropped,
 * names are refreshed from the live menu, counts are clamped to each menu's
 * real active product count, and newly added categories are appended visible —
 * so the saved configuration always matches the current menu.
 */
export async function saveSection6ConfigAction(input: unknown): Promise<{
  ok: boolean;
  config?: Section6MenuConfig;
  dropped?: number;
  error?: string;
}> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return {
      ok: false,
      error:
        e instanceof Error
          ? e.message
          : "You cannot change the Section 6 configuration.",
    };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const [categories, categoryCounts, menuProducts, tabs] = await Promise.all([
    loadRailCategories(restaurantId),
    activeCountsByCategory(restaurantId),
    loadMenuProducts(restaurantId),
    loadTabs(restaurantId),
  ]);

  const requested = normalizeSection6MenuConfig(input);
  const liveIds = new Set(categories.map((category) => category.id));
  const dropped = requested.menus.filter(
    (menu) => !liveIds.has(menu.categoryId)
  ).length;

  const config = mergeSection6Menus(
    requested,
    categories,
    categoryCounts
  );

  // Badge overrides may only reference products that really exist in that
  // menu — anything else (deleted items, wrong category) is dropped.
  const liveProductIds = new Map<string, Set<string>>();
  for (const [categoryId, products] of Object.entries(menuProducts)) {
    liveProductIds.set(
      categoryId,
      new Set(products.map((product) => product.id))
    );
  }
  config.menus = config.menus.map((menu) => ({
    ...menu,
    products: menu.products.filter(
      (badge) => liveProductIds.get(menu.categoryId)?.has(badge.itemId) ?? false
    ),
    // Only live tab ids survive; a deleted tab silently unassigns the menu
    // (empty = shows on every tab).
    tabIds: menu.tabIds.filter((tabId) =>
      tabs.some((tab) => tab.id === tabId)
    ),
  }));

  try {
    const supabase = await createClient();
    const { error } = await supabase.from("app_settings").upsert(
      {
        restaurant_id: restaurantId,
        key: SECTION6_MENU_SETTINGS_KEY,
        value: config,
      },
      { onConflict: "restaurant_id,key" }
    );
    if (error) {
      console.error("[SECTION 6] save failed", error);
      return {
        ok: false,
        error: "Could not save the Section 6 configuration. Please try again.",
      };
    }
    return { ok: true, config, dropped };
  } catch {
    return {
      ok: false,
      error: "Could not save the Section 6 configuration. Please try again.",
    };
  }
}
