"use server";

import { requirePageEdit, requirePageLevel } from "@/lib/require-access";
import { createClient } from "@/lib/supabase/server";

const KEY = "user_app_taxes";
const PAGE = "User App";

export interface TaxesConfig {
  enabled: boolean;
  ratePercent: number;
  updatedAt?: string;
}

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" && data ? data : null;
}

/** null = never configured — taxes use the app's built-in default (5%). */
export async function getTaxesAction(): Promise<{
  ok: boolean;
  config?: TaxesConfig | null;
  error?: string;
}> {
  try {
    await requirePageLevel(PAGE, "view");
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "You cannot view taxes.",
    };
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
      .eq("key", KEY)
      .maybeSingle();
    if (error) return { ok: false, error: "Failed to load settings." };

    const value = (data as { value: Record<string, unknown> } | null)?.value;
    if (!value || typeof value.enabled !== "boolean") {
      return { ok: true, config: null };
    }
    return {
      ok: true,
      config: {
        enabled: value.enabled,
        ratePercent:
          typeof value.rate_percent === "number" ? value.rate_percent : 0,
        updatedAt:
          typeof value.updated_at === "string" ? value.updated_at : undefined,
      },
    };
  } catch {
    return { ok: false, error: "Failed to load settings." };
  }
}

export async function saveTaxesAction(input: {
  enabled: boolean;
  ratePercent?: number;
}): Promise<{
  ok: boolean;
  config?: TaxesConfig;
  error?: string;
}> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "You cannot edit taxes.",
    };
  }

  const { enabled } = input;
  let rate = 0;
  if (enabled) {
    const raw = input.ratePercent;
    if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0 || raw > 100) {
      return { ok: false, error: "Enter a valid tax percentage between 0 and 100." };
    }
    rate = raw;
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  try {
    const supabase = await createClient();
    const value = {
      enabled,
      rate_percent: rate,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase
      .from("app_settings")
      .upsert(
        { restaurant_id: restaurantId, key: KEY, value },
        { onConflict: "restaurant_id,key" },
      );
    if (error) {
      console.error("[USER APP TAXES] save failed", error);
      return { ok: false, error: "Failed to save taxes." };
    }
    return { ok: true, config: { enabled, ratePercent: rate, updatedAt: value.updated_at } };
  } catch {
    return { ok: false, error: "Failed to save taxes." };
  }
}
