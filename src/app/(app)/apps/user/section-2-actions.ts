"use server";

import { createClient } from "@/lib/supabase/server";
import { currentPagePermissions, requirePageEdit } from "@/lib/require-access";
import { canViewPage } from "@/lib/page-access";
import { listProductCatalogAction } from "./product-cards-actions";
import {
  SECTION2_CARDS_SETTINGS_KEY,
  normalizeSection2CardsConfig,
  validateProductCardsDraft,
  type Section2CardsConfig,
} from "@/lib/section2-cards";

const PAGE = "User App";

/** A dashboard tab row (id + shown name), used by the per-tab editor. */
export interface Section2TabRef {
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
async function listTabs(restaurantId: string): Promise<Section2TabRef[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("home_tabs")
    .select("id,name")
    .eq("restaurant_id", restaurantId)
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) return [];
  return ((data ?? []) as Record<string, unknown>[]).flatMap((row) => {
    const id = typeof row.id === "string" ? row.id.trim() : "";
    if (!id) return [];
    return [{ id, name: typeof row.name === "string" ? row.name : "" }];
  });
}

/**
 * Loads the Section 2 configuration (normalized; auto mode never re-enabled)
 * plus the catalog picker data.
 *
 * The stored value is either:
 *   - legacy flat `Section2CardsConfig` (restaurants with no tabs), or
 *   - `{ version: 2, byTab: { tabId: config } }` (per-tab isolated content).
 *
 * A legacy value is migrated in-memory to the first tab, so the current
 * content becomes Tab 1's until the owner saves per-tab configs.
 */
export async function getSection2CardsInitAction(): Promise<{
  ok: boolean;
  tabs: Section2TabRef[];
  configsByTab?: Record<string, Section2CardsConfig | null>;
  legacyConfig?: Section2CardsConfig | null;
  hasSavedConfig?: boolean;
  products?: Awaited<ReturnType<typeof listProductCatalogAction>>["products"];
  categories?: Awaited<ReturnType<typeof listProductCatalogAction>>["categories"];
  error?: string;
}> {
  try {
    await requirePageView();
  } catch (e) {
    return {
      ok: false,
      tabs: [],
      error: e instanceof Error ? e.message : "You do not have access to this page.",
    };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, tabs: [], error: "Your restaurant could not be resolved." };
  }

  const [configResult, catalogResult, tabs] = await Promise.all([
    (async () => {
      try {
        const supabase = await createClient();
        const { data, error } = await supabase
          .from("app_settings")
          .select("value")
          .eq("restaurant_id", restaurantId)
          .eq("key", SECTION2_CARDS_SETTINGS_KEY)
          .maybeSingle();
        if (error || !data) return { raw: null as unknown, hasSavedConfig: false };
        return { raw: (data as { value?: unknown }).value, hasSavedConfig: true };
      } catch {
        return { raw: null as unknown, hasSavedConfig: false };
      }
    })(),
    listProductCatalogAction(),
    listTabs(restaurantId),
  ]);

  if (!catalogResult.ok || !catalogResult.products) {
    return {
      ok: false,
      tabs,
      error: catalogResult.error || "Could not load your menu.",
    };
  }

  const raw = configResult.raw as
    | { version?: unknown; byTab?: unknown }
    | null
    | undefined;
  const rawByTab = raw && typeof raw === "object" ? raw.byTab : null;

  // Per-tab shape: strip to known tabs, normalize each entry.
  if (rawByTab && typeof rawByTab === "object" && tabs.length > 0) {
    const configsByTab: Record<string, Section2CardsConfig | null> = {};
    for (const tab of tabs) {
      const entry = (rawByTab as Record<string, unknown>)[tab.id];
      configsByTab[tab.id] = entry == null ? null : normalizeSection2CardsConfig(entry);
    }
    return {
      ok: true,
      tabs,
      configsByTab,
      hasSavedConfig: configResult.hasSavedConfig,
      products: catalogResult.products,
      categories: catalogResult.categories ?? [],
    };
  }

  // Legacy flat shape: becomes the first tab's content.
  const legacyConfig = raw ? normalizeSection2CardsConfig(raw) : null;
  const configsByTab: Record<string, Section2CardsConfig | null> = {};
  if (tabs.length > 0) {
    tabs.forEach((tab, index) => {
      configsByTab[tab.id] = index === 0 ? legacyConfig : null;
    });
  }

  return {
    ok: true,
    tabs,
    configsByTab,
    legacyConfig,
    hasSavedConfig: configResult.hasSavedConfig,
    products: catalogResult.products,
    categories: catalogResult.categories ?? [],
  };
}

/**
 * Persists the Section 2 configuration. The payload is normalized server-side
 * (auto mode forced off, rows/products clamped) and validated before storage.
 *
 * Two accepted shapes:
 *   - `{ byTab: { tabId: config } }` — per-tab isolated content (used when
 *     the restaurant has Home Screen Tabs). Every tab id is verified against
 *     this restaurant's tabs before anything is stored.
 *   - a flat `Section2CardsConfig` — legacy single-content shape (restaurants
 *     without tabs; keeps the pre-per-tab behaviour intact).
 */
export async function saveSection2CardsConfigAction(
  input: unknown
): Promise<{
  ok: boolean;
  config?: Section2CardsConfig;
  byTab?: Record<string, Section2CardsConfig>;
  error?: string;
}> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "You cannot change the Section 2 configuration.",
    };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const raw = input as { byTab?: unknown } | null | undefined;
  const rawByTab =
    raw && typeof raw === "object" && raw.byTab !== undefined ? raw.byTab : null;

  // ── Per-tab shape ──
  if (rawByTab && typeof rawByTab === "object") {
    const tabs = await listTabs(restaurantId);
    if (tabs.length === 0) {
      return { ok: false, error: "No tabs are configured yet. Add Home Screen Tabs first." };
    }
    const validTabIds = new Set(tabs.map((t) => t.id));
    const byTab: Record<string, Section2CardsConfig> = {};
    for (const [tabId, value] of Object.entries(rawByTab as Record<string, unknown>)) {
      if (!validTabIds.has(tabId)) continue;
      const config = normalizeSection2CardsConfig(value);
      const tabName = tabs.find((t) => t.id === tabId)?.name ?? "Tab";
      const validationError = validateProductCardsDraft(config);
      if (validationError) {
        return { ok: false, error: `${tabName}: ${validationError}` };
      }
      byTab[tabId] = config;
    }
    if (Object.keys(byTab).length === 0) {
      return { ok: false, error: "Nothing to save — pick a tab first." };
    }

    try {
      const supabase = await createClient();
      const { error } = await supabase.from("app_settings").upsert(
        {
          restaurant_id: restaurantId,
          key: SECTION2_CARDS_SETTINGS_KEY,
          value: { version: 2, byTab },
        },
        { onConflict: "restaurant_id,key" }
      );
      if (error) {
        console.error("[SECTION 2] save failed", error);
        return { ok: false, error: "Could not save the Section 2 configuration. Please try again." };
      }
      return { ok: true, byTab };
    } catch {
      return { ok: false, error: "Could not save the Section 2 configuration. Please try again." };
    }
  }

  // ── Legacy flat shape ──
  const config = normalizeSection2CardsConfig(input);
  const validationError = validateProductCardsDraft(config);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.from("app_settings").upsert(
      {
        restaurant_id: restaurantId,
        key: SECTION2_CARDS_SETTINGS_KEY,
        value: config,
      },
      { onConflict: "restaurant_id,key" }
    );
    if (error) {
      console.error("[SECTION 2] save failed", error);
      return { ok: false, error: "Could not save the Section 2 configuration. Please try again." };
    }
    return { ok: true, config };
  } catch {
    return { ok: false, error: "Could not save the Section 2 configuration. Please try again." };
  }
}
