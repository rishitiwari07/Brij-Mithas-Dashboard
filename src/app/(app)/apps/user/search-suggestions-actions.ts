"use server";

import { createClient } from "@/lib/supabase/server";
import { currentPagePermissions, requirePageEdit } from "@/lib/require-access";
import { canViewPage } from "@/lib/page-access";
import {
  SEARCH_SUGGESTIONS_SETTINGS_KEY,
  normalizeSearchSuggestionsConfig,
  type SearchSuggestionsConfig,
} from "@/lib/search-suggestions";

const PAGE = "User App";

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

export async function getSearchSuggestionsAction(): Promise<{
  ok: boolean;
  config?: SearchSuggestionsConfig | null;
  error?: string;
}> {
  try {
    await requirePageView();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "You do not have access to this page." };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("app_settings")
      .select("value")
      .eq("restaurant_id", restaurantId)
      .eq("key", SEARCH_SUGGESTIONS_SETTINGS_KEY)
      .maybeSingle();
    if (error || !data) return { ok: true, config: null };
    return {
      ok: true,
      config: normalizeSearchSuggestionsConfig((data as { value?: unknown }).value),
    };
  } catch {
    return { ok: true, config: null };
  }
}

export async function saveSearchSuggestionsAction(
  input: unknown
): Promise<{ ok: boolean; config?: SearchSuggestionsConfig; error?: string }> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "You cannot change the search suggestions." };
  }

  const config = normalizeSearchSuggestionsConfig(input);
  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.from("app_settings").upsert(
      { restaurant_id: restaurantId, key: SEARCH_SUGGESTIONS_SETTINGS_KEY, value: config },
      { onConflict: "restaurant_id,key" }
    );
    if (error) {
      console.error("[SEARCH SUGGESTIONS] save failed", error);
      return { ok: false, error: "Could not save the search suggestions. Please try again." };
    }
    return { ok: true, config };
  } catch {
    return { ok: false, error: "Could not save the search suggestions. Please try again." };
  }
}
