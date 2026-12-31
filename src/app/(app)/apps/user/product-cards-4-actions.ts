"use server";

import {
  PRODUCT_CARDS_4_SETTINGS_KEY,
  normalizeProductCards4Config,
  validateProductCards4Draft,
  type ProductCards4Config,
} from "@/lib/product-cards-4";
import { currentPagePermissions, requirePageEdit } from "@/lib/require-access";
import { canViewPage } from "@/lib/page-access";
import { createClient } from "@/lib/supabase/server";

/**
 * Server actions for the User App → "Product Cards 4" screen.
 *
 * Reads come from the same per-tenant `app_settings` mechanism the rest of the
 * User App configuration uses (`/apps/user` card order, Product Cards 2): one
 * row, key `home_product_cards_4`, scoped to the restaurant resolved from the
 * session — never from the browser.
 *
 * The action stores only item ids + presentation settings. Products themselves
 * stay in `public.items`; nothing here inserts or duplicates catalog rows.
 * The product catalog read is the same one Product Cards 1 uses.
 */
const PAGE = "User App";
const TABLE = "app_settings";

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

/**
 * The saved configuration, or `null` when this section has never been saved.
 * The caller seeds sensible defaults from the catalog in that case.
 */
export async function getProductCards4ConfigAction(): Promise<{
  ok: boolean;
  config?: ProductCards4Config | null;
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
      .eq("key", PRODUCT_CARDS_4_SETTINGS_KEY)
      .maybeSingle();

    if (error) {
      console.error("[PRODUCT CARDS 4] read failed", error);
      return { ok: false, error: "Could not load the Product Cards 4 configuration." };
    }

    if (!data) return { ok: true, config: null, hasSavedConfig: false };

    return {
      ok: true,
      config: normalizeProductCards4Config((data as { value?: unknown }).value),
      hasSavedConfig: true,
    };
  } catch {
    return { ok: false, error: "Could not load the Product Cards 4 configuration." };
  }
}

/**
 * Saves the whole draft (heading, subtitle, columns, cards) in one atomic
 * upsert, then re-reads it so the caller can verify what is actually persisted.
 */
export async function saveProductCards4ConfigAction(
  draft: unknown
): Promise<{
  ok: boolean;
  config?: ProductCards4Config;
  error?: string;
}> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You cannot change the User App configuration.") };
  }

  const validationError = validateProductCards4Draft(draft);
  if (validationError) return { ok: false, error: validationError };

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const config = normalizeProductCards4Config(draft);

  try {
    const supabase = await createClient();
    const { error } = await supabase.from(TABLE).upsert(
      {
        restaurant_id: restaurantId,
        key: PRODUCT_CARDS_4_SETTINGS_KEY,
        // The row's own `updated_at` column is maintained by its trigger; the
        // jsonb payload stays exactly the versioned configuration shape.
        value: config,
      },
      { onConflict: "restaurant_id,key" }
    );

    if (error) {
      console.error("[PRODUCT CARDS 4] save failed", error);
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
      .eq("key", PRODUCT_CARDS_4_SETTINGS_KEY)
      .maybeSingle();

    if (readError || !data) {
      return {
        ok: false,
        error: "The configuration was saved but could not be reloaded. Refresh the page.",
      };
    }

    return {
      ok: true,
      config: normalizeProductCards4Config((data as { value?: unknown }).value),
    };
  } catch {
    return {
      ok: false,
      error: "Could not save the configuration. Your changes are kept — please retry.",
    };
  }
}
