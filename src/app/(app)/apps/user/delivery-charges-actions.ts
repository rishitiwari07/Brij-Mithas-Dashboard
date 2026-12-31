"use server";

import { requirePageEdit, requirePageLevel } from "@/lib/require-access";
import { createClient } from "@/lib/supabase/server";

const KEY = "user_app_delivery_charges";
const PAGE = "User App";

export type DeliveryChargeMode = "free" | "fixed" | "free_above";

export interface CustomerDeliveryCharge {
  mode: DeliveryChargeMode;
  charge: number;
  freeAbove: number;
  updatedAt?: string;
}

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" && data ? data : null;
}

/** null = never configured — the page shows "Not configured yet". */
export async function getCustomerDeliveryChargeAction(): Promise<{
  ok: boolean;
  config?: CustomerDeliveryCharge | null;
  error?: string;
}> {
  try {
    await requirePageLevel(PAGE, "view");
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "You cannot view delivery charges.",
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
    if (!value || typeof value.mode !== "string") {
      return { ok: true, config: null };
    }
    const mode = value.mode as DeliveryChargeMode;
    if (mode !== "free" && mode !== "fixed" && mode !== "free_above") {
      return { ok: true, config: null };
    }
    return {
      ok: true,
      config: {
        mode,
        charge: typeof value.charge === "number" ? value.charge : 0,
        freeAbove: typeof value.free_above === "number" ? value.free_above : 0,
        updatedAt:
          typeof value.updated_at === "string" ? value.updated_at : undefined,
      },
    };
  } catch {
    return { ok: false, error: "Failed to load settings." };
  }
}

export async function saveCustomerDeliveryChargeAction(input: {
  mode: DeliveryChargeMode;
  charge?: number;
  freeAbove?: number;
}): Promise<{
  ok: boolean;
  config?: CustomerDeliveryCharge;
  error?: string;
}> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return {
      ok: false,
      error:
        e instanceof Error ? e.message : "You cannot edit delivery charges.",
    };
  }

  const { mode, charge, freeAbove } = input;
  if (mode !== "free" && mode !== "fixed" && mode !== "free_above") {
    return { ok: false, error: "Choose a valid delivery charge mode." };
  }

  const needsCharge = mode === "fixed" || mode === "free_above";
  if (
    needsCharge &&
    (typeof charge !== "number" || !Number.isFinite(charge) || charge < 0)
  ) {
    return {
      ok: false,
      error: "Enter a valid, non-negative delivery charge.",
    };
  }
  if (
    mode === "free_above" &&
    (typeof freeAbove !== "number" ||
      !Number.isFinite(freeAbove) ||
      freeAbove < 0)
  ) {
    return {
      ok: false,
      error: "Enter a valid, non-negative free delivery threshold.",
    };
  }

  const safeCharge = needsCharge && typeof charge === "number" ? charge : 0;
  const safeFreeAbove =
    mode === "free_above" && typeof freeAbove === "number" ? freeAbove : 0;

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  try {
    const supabase = await createClient();
    const value = {
      mode,
      charge: safeCharge,
      free_above: safeFreeAbove,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase
      .from("app_settings")
      .upsert(
        { restaurant_id: restaurantId, key: KEY, value },
        { onConflict: "restaurant_id,key" },
      );
    if (error) {
      console.error("[USER APP DELIVERY CHARGES] save failed", error);
      return { ok: false, error: "Failed to save delivery charges." };
    }
    return {
      ok: true,
      config: {
        mode,
        charge: safeCharge,
        freeAbove: safeFreeAbove,
        updatedAt: value.updated_at,
      },
    };
  } catch {
    return { ok: false, error: "Failed to save delivery charges." };
  }
}
