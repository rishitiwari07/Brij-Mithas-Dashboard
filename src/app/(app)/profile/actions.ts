"use server";

import { createClient } from "@/lib/supabase/server";
import { getMemberIdentity, getRestaurantSettings, saveSettingsSection } from "../settings/actions";
import {
  validateProfileDraft,
  type ProfileDraft,
  type RestaurantProfileView,
  type RestaurantRecord,
} from "./shared";

/**
 * Restaurant Profile (`/profile`) — read model + the one write the existing
 * permission model already supports.
 *
 * Every id is resolved server-side from the caller's own session
 * (`current_restaurant_id()` / `restaurant_profile()`); nothing on the page
 * accepts a browser-supplied restaurant id, and RLS still runs on every query.
 */

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" ? data : null;
}

/**
 * The signed-in member's own tenant row (onboarding-captured). Returns the
 * restaurant id even when the row itself is unavailable, so the page can still
 * show the id and explain what is missing.
 */
export async function getRestaurantRecord(): Promise<{
  restaurantId: string | null;
  restaurant: RestaurantRecord | null;
}> {
  const restaurantId = await currentRestaurantId();
  if (!restaurantId) return { restaurantId: null, restaurant: null };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("restaurant_profile");
  if (error || !Array.isArray(data) || data.length === 0) {
    return { restaurantId, restaurant: null };
  }
  return { restaurantId, restaurant: data[0] as RestaurantRecord };
}

/** Everything `/profile` renders, in one round trip. */
export async function getProfileView(): Promise<RestaurantProfileView> {
  const [{ restaurantId, restaurant }, settings, member] = await Promise.all([
    getRestaurantRecord(),
    getRestaurantSettings(),
    getMemberIdentity(),
  ]);
  return { restaurantId, restaurant, settings, member };
}

/**
 * The three strings the header needs (account pill + breadcrumb chip), fetched
 * once when the shell mounts. Still only ever the caller's own member row and
 * restaurant.
 */
export async function getHeaderIdentity(): Promise<{
  fullName: string;
  email: string;
  role: string;
  restaurantName: string;
}> {
  const [member, { restaurant }] = await Promise.all([
    getMemberIdentity(),
    getRestaurantRecord(),
  ]);
  return {
    fullName: (member?.full_name ?? "").trim(),
    email: (member?.email ?? "").trim(),
    role: (member?.role ?? "").trim(),
    restaurantName: (restaurant?.name ?? "").trim(),
  };
}

/**
 * Save the editable profile fields. Same table, same permission gate
 * (`Settings` → edit) and the same action the Settings screen already uses, so
 * there is exactly one write path for `restaurant_settings.profile`.
 */
export async function saveProfileAction(
  draft: ProfileDraft
): Promise<{ error?: string }> {
  const errors = validateProfileDraft(draft);
  const first = Object.values(errors)[0];
  if (first) return { error: first };

  try {
    await saveSettingsSection("profile", {
      name: draft.name.trim(),
      contact_email: draft.contact_email.trim(),
      contact_phone: draft.contact_phone.trim(),
      website: draft.website.trim(),
      address: draft.address.trim(),
    });
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not save your profile." };
  }
}
