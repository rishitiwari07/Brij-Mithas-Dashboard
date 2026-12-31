"use server";

import { canViewPage } from "@/lib/page-access";
import {
  normalizeProductCardsConfig,
  validateProductCardsDraft,
  type ProductCardsConfig,
} from "@/lib/product-cards";
import { currentPagePermissions, requirePageEdit } from "@/lib/require-access";
import { createClient } from "@/lib/supabase/server";

/**
 * Server actions for the User App → "Product Cards 3" screen.
 *
 * Reads come from the same per-tenant `app_settings` mechanism the rest of the
 * User App configuration uses (`/apps/user` card order, Product Cards 1): one
 * row, key `home_product_cards_3`, scoped to the restaurant resolved from the
 * session — never from the browser.
 *
 * The action stores only item ids + presentation settings. Products themselves
 * stay in `public.items`; nothing here inserts or duplicates catalog rows.
 * The product catalog read is the same one Product Cards 1 uses.
 */
const PAGE = "User App";
const TABLE = "app_settings";
const PRODUCT_CARDS_3_SETTINGS_KEY = "home_product_cards_3";

export interface CatalogProduct {
  id: string;
  name: string;
  price: number;
  mrp: number;
  imageUrl: string;
  categoryId: string | null;
  categoryName: string | null;
  inStock: boolean;
  isActive: boolean;
  featured: boolean;
  sortOrder: number;
}

export interface CatalogCategory {
  id: string;
  name: string;
}

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" && data ? data : null;
}

async function requirePageView(): Promise<void> {
  const permissions = await currentPagePermissions();
  if (!canViewPage(permissions, PAGE)) {
    throw new Error("You do not have access to this page.");
  }
}

function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

function firstImageUrl(raw: unknown): string {
  if (!Array.isArray(raw)) return "";
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const url = (entry as Record<string, unknown>).url;
    if (typeof url === "string" && url.trim()) return url.trim();
  }
  return "";
}

/**
 * The saved configuration, or `null` when this section has never been saved.
 * The caller seeds sensible defaults from the catalog in that case.
 */
export async function getProductCards3ConfigAction(): Promise<{
  ok: boolean;
  config?: ProductCardsConfig | null;
  hasSavedConfig?: boolean;
  error?: string;
}> {
  try {
    await requirePageView();
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from(TABLE)
      .select("value")
      .eq("restaurant_id", restaurantId)
      .eq("key", PRODUCT_CARDS_3_SETTINGS_KEY)
      .maybeSingle();

    if (error) {
      console.error("[PRODUCT CARDS 3] read failed", error);
      return { ok: false, error: "Could not load the Product Cards 3 configuration." };
    }

    if (!data) return { ok: true, config: null, hasSavedConfig: false };

    return {
      ok: true,
      config: normalizeProductCardsConfig((data as { value?: unknown }).value),
      hasSavedConfig: true,
    };
  } catch {
    return { ok: false, error: "Could not load the Product Cards 3 configuration." };
  }
}

/**
 * Real catalog for the picker and preview: existing `items` rows (with their
 * category and availability) plus the category list used by the filter. No
 * product is created here and ids are the app's own primary keys.
 */
export async function listProductCatalogAction(): Promise<{
  ok: boolean;
  products?: CatalogProduct[];
  categories?: CatalogCategory[];
  error?: string;
}> {
  try {
    await requirePageView();
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  try {
    const supabase = await createClient();

    const [{ data: items, error: itemsError }, { data: categories, error: categoriesError }] =
      await Promise.all([
        supabase
          .from("items")
          .select(
            "id,name,price,mrp,images,category_id,in_stock,is_active,featured,sort_order"
          )
          .eq("restaurant_id", restaurantId)
          // Same order the customer app's default rail uses.
          .order("featured", { ascending: false })
          .order("sort_order", { ascending: true })
          .limit(500),
        supabase
          .from("menu_categories")
          .select("id,name")
          .eq("restaurant_id", restaurantId)
          .order("sort_order", { ascending: true })
          .limit(200),
      ]);

    if (itemsError) {
      console.error("[PRODUCT CARDS 3] catalog read failed", itemsError);
      return { ok: false, error: "Could not load your menu items." };
    }
    if (categoriesError) {
      console.error("[PRODUCT CARDS 3] category read failed", categoriesError);
      return { ok: false, error: "Could not load your menu categories." };
    }

    const categoryRows = (categories ?? []) as Array<{ id: string; name: string }>;
    const categoryNames = new Map(categoryRows.map((c) => [c.id, c.name]));

    const products: CatalogProduct[] = (items ?? []).map((row) => {
      const raw = row as Record<string, unknown>;
      const categoryId = typeof raw.category_id === "string" ? raw.category_id : null;
      return {
        id: String(raw.id ?? ""),
        name: typeof raw.name === "string" ? raw.name : "",
        price: typeof raw.price === "number" ? raw.price : Number(raw.price ?? 0),
        mrp: typeof raw.mrp === "number" ? raw.mrp : Number(raw.mrp ?? 0),
        imageUrl: firstImageUrl(raw.images),
        categoryId,
        categoryName: categoryId ? categoryNames.get(categoryId) ?? null : null,
        inStock: raw.in_stock !== false,
        isActive: raw.is_active !== false,
        featured: raw.featured === true,
        sortOrder: typeof raw.sort_order === "number" ? raw.sort_order : 0,
      };
    });

    return {
      ok: true,
      products: products.filter((p) => p.id),
      categories: categoryRows,
    };
  } catch {
    return { ok: false, error: "Could not load your menu." };
  }
}

/**
 * Saves the whole draft (heading, subtitle, rows, cards) in one atomic upsert,
 * then re-reads it so the caller can verify what is actually persisted.
 */
export async function saveProductCards3ConfigAction(
  draft: unknown
): Promise<{
  ok: boolean;
  config?: ProductCardsConfig;
  error?: string;
}> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You cannot change the User App configuration.") };
  }

  const validationError = validateProductCardsDraft(draft);
  if (validationError) return { ok: false, error: validationError };

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const config = normalizeProductCardsConfig(draft);

  try {
    const supabase = await createClient();
    const { error } = await supabase.from(TABLE).upsert(
      {
        restaurant_id: restaurantId,
        key: PRODUCT_CARDS_3_SETTINGS_KEY,
        // The row's own `updated_at` column is maintained by its trigger; the
        // jsonb payload stays exactly the versioned configuration shape.
        value: config,
      },
      { onConflict: "restaurant_id,key" }
    );

    if (error) {
      console.error("[PRODUCT CARDS 3] save failed", error);
      return {
        ok: false,
        error: "Could not save the configuration. Your changes are kept — please retry.",
      };
    }

    // Verify persistence: the same row, read back through RLS.
    const { data, error: readError } = await supabase
      .from(TABLE)
      .select("value")
      .eq("restaurant_id", restaurantId)
      .eq("key", PRODUCT_CARDS_3_SETTINGS_KEY)
      .maybeSingle();

    if (readError || !data) {
      return {
        ok: false,
        error: "The configuration was saved but could not be reloaded. Refresh the page.",
      };
    }

    return {
      ok: true,
      config: normalizeProductCardsConfig((data as { value?: unknown }).value),
    };
  } catch {
    return {
      ok: false,
      error: "Could not save the configuration. Your changes are kept — please retry.",
    };
  }
}
