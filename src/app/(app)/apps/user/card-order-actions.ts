"use server";

import { createClient } from "@/lib/supabase/server";
import { requirePageEdit } from "@/lib/require-access";
import {
  DEFAULT_USER_APP_CARD_ORDER,
  isValidUserAppCardOrder,
  normalizeUserAppCardOrder,
  type UserAppCardId,
} from "@/lib/user-app-cards";

/**
 * The card order of the `/apps/user` hub.
 *
 * Same mechanism as the dashboard's layout: one per-tenant `app_settings` row
 * (key `user_app_card_order`), scoped to the caller's own restaurant, so the
 * order survives a refresh and a new session and cannot collide with any other
 * preference. Writes need `edit` on the User App page.
 */
const PAGE = "User App";

const CARD_ORDER_KEY = "user_app_card_order";

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" ? data : null;
}

/** The saved order, reconciled against the cards this build ships. */
export async function getUserAppCardOrder(): Promise<UserAppCardId[]> {
  try {
    const restaurantId = await currentRestaurantId();
    if (!restaurantId) return [...DEFAULT_USER_APP_CARD_ORDER];

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("app_settings")
      .select("value")
      .eq("restaurant_id", restaurantId)
      .eq("key", CARD_ORDER_KEY)
      .maybeSingle();

    // No row yet, or a transient read failure: the default order still renders
    // the hub, so the page never waits on this.
    if (error || !data) return [...DEFAULT_USER_APP_CARD_ORDER];

    const value = (data as { value?: unknown }).value;
    const order =
      value && typeof value === "object" && "order" in value
        ? (value as { order?: unknown }).order
        : value;

    return normalizeUserAppCardOrder(order);
  } catch {
    return [...DEFAULT_USER_APP_CARD_ORDER];
  }
}

/**
 * Persist a new card order. The payload is validated against the card whitelist
 * first, so a client cannot store unknown ids, duplicates or a partial list.
 */
export async function saveUserAppCardOrder(
  order: unknown
): Promise<{ ok: boolean; order?: UserAppCardId[]; error?: string }> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "You cannot change the User App layout.",
    };
  }

  if (!isValidUserAppCardOrder(order)) {
    return { ok: false, error: "That card order is not valid. Reload the page and try again." };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  try {
    const supabase = await createClient();
    const value = { order, updated_at: new Date().toISOString() };
    const { error } = await supabase
      .from("app_settings")
      .upsert({ restaurant_id: restaurantId, key: CARD_ORDER_KEY, value }, {
        onConflict: "restaurant_id,key",
      });
    if (error) {
      console.error("[USER APP CARD ORDER] save failed", error);
      return { ok: false, error: "Could not save the User App layout. Please try again." };
    }
    return { ok: true, order };
  } catch {
    return { ok: false, error: "Could not save the User App layout. Please try again." };
  }
}
