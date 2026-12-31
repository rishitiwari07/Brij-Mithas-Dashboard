"use server";

import { requirePageEdit, requirePageLevel } from "@/lib/require-access";
import { createClient } from "@/lib/supabase/server";

const KEY = "rider_delivery_payment";

export interface RiderDeliveryPayment {
  amount: number;
  active: boolean;
  updatedAt?: string;
}

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" && data ? data : null;
}

/** null = never configured — the Rider App shows a "not configured" state. */
export async function getRiderDeliveryPaymentAction(): Promise<{
  ok: boolean;
  payment?: RiderDeliveryPayment | null;
  error?: string;
}> {
  await requirePageLevel("Rider App", "view");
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
    if (!value || typeof value.amount !== "number") {
      return { ok: true, payment: null };
    }
    return {
      ok: true,
      payment: {
        amount: value.amount,
        active: value.active === true,
        updatedAt:
          typeof value.updated_at === "string" ? value.updated_at : undefined,
      },
    };
  } catch {
    return { ok: false, error: "Failed to load settings." };
  }
}

export async function saveRiderDeliveryPaymentAction(input: {
  amount: number;
  active: boolean;
}): Promise<{ ok: boolean; payment?: RiderDeliveryPayment; error?: string }> {
  await requirePageEdit("Rider App");

  const { amount, active } = input;
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) {
    return { ok: false, error: "Enter a valid, non-negative amount." };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  try {
    const supabase = await createClient();
    const value = { amount, active, updated_at: new Date().toISOString() };
    const { error } = await supabase
      .from("app_settings")
      .upsert(
        { restaurant_id: restaurantId, key: KEY, value },
        { onConflict: "restaurant_id,key" }
      );
    if (error) {
      console.error("[RIDER DELIVERY PAYMENT] save failed", error);
      return { ok: false, error: "Failed to save delivery payment." };
    }
    return { ok: true, payment: { amount, active, updatedAt: value.updated_at } };
  } catch {
    return { ok: false, error: "Failed to save delivery payment." };
  }
}
