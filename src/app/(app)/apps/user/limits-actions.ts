"use server";

import { createClient } from "@/lib/supabase/server";
import { requirePageEdit } from "@/lib/require-access";
import {
  DEFAULT_LIMITS,
  parseLimits,
  type LimitsConfig,
} from "./limits-shared";

const PAGE = "User App";
const KEY = "user_app_limits";

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" && data ? data : null;
}

export async function getLimitsAction(): Promise<{
  ok: boolean;
  config?: LimitsConfig;
  error?: string;
}> {
  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("app_settings")
    .select("value")
    .eq("restaurant_id", restaurantId)
    .eq("key", KEY)
    .maybeSingle();
  if (!data) return { ok: true, config: DEFAULT_LIMITS };
  return { ok: true, config: parseLimits((data as { value?: unknown }).value) };
}

export async function saveLimitsAction(input: LimitsConfig): Promise<{
  ok: boolean;
  config?: LimitsConfig;
  error?: string;
}> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "You cannot edit the User App limits.",
    };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const config = parseLimits(input);
  const supabase = await createClient();
  const { error } = await supabase.from("app_settings").upsert(
    {
      restaurant_id: restaurantId,
      key: KEY,
      value: { ...config, updated_at: new Date().toISOString() },
    },
    { onConflict: "restaurant_id,key" }
  );
  if (error) {
    console.error("[APP LIMITS SAVE FAILED]", error);
    return { ok: false, error: "Could not save the limits." };
  }
  return { ok: true, config };
}
