"use server";

import { requirePageEdit, requirePageLevel } from "@/lib/require-access";
import { createClient } from "@/lib/supabase/server";

const KEY = "rider_payment_config";
const PAGE = "Rider App";

export type RiderPaymentMode = "fixed" | "percent" | "salary";

export interface RiderPaymentConfig {
  mode: RiderPaymentMode;
  fixedAmount: number;
  percent: number;
  salary: number;
  updatedAt?: string;
}

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" && data ? data : null;
}

/** null = never configured. */
export async function getRiderPaymentAction(): Promise<{
  ok: boolean;
  config?: RiderPaymentConfig | null;
  error?: string;
}> {
  try {
    await requirePageLevel(PAGE, "view");
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "You cannot edit rider payment.",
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
    const mode = value.mode as RiderPaymentMode;
    if (mode !== "fixed" && mode !== "percent" && mode !== "salary") {
      return { ok: true, config: null };
    }
    return {
      ok: true,
      config: {
        mode,
        fixedAmount: typeof value.fixed_amount === "number" ? value.fixed_amount : 0,
        percent: typeof value.percent === "number" ? value.percent : 0,
        salary: typeof value.salary === "number" ? value.salary : 0,
        updatedAt: typeof value.updated_at === "string" ? value.updated_at : undefined,
      },
    };
  } catch {
    return { ok: false, error: "Failed to load settings." };
  }
}

export async function saveRiderPaymentAction(input: {
  mode: RiderPaymentMode;
  fixedAmount?: number;
  percent?: number;
  salary?: number;
}): Promise<{
  ok: boolean;
  config?: RiderPaymentConfig;
  error?: string;
}> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "You cannot edit rider payment.",
    };
  }

  const { mode } = input;
  if (mode !== "fixed" && mode !== "percent" && mode !== "salary") {
    return { ok: false, error: "Choose a valid payment mode." };
  }

  const nonNegative = (v: unknown): v is number =>
    typeof v === "number" && Number.isFinite(v) && v >= 0;

  const fixedAmount = mode === "fixed" ? (input.fixedAmount ?? 0) : 0;
  const percent = mode === "percent" ? (input.percent ?? 0) : 0;
  const salary = mode === "salary" ? (input.salary ?? 0) : 0;

  if (mode === "fixed" && !nonNegative(fixedAmount)) {
    return { ok: false, error: "Enter a valid, non-negative amount per delivery." };
  }
  if (mode === "percent" && (!nonNegative(percent) || percent > 100)) {
    return { ok: false, error: "Enter a valid percentage between 0 and 100." };
  }
  if (mode === "salary" && !nonNegative(salary)) {
    return { ok: false, error: "Enter a valid, non-negative salary." };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  try {
    const supabase = await createClient();
    const value = {
      mode,
      fixed_amount: fixedAmount,
      percent,
      salary,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase
      .from("app_settings")
      .upsert(
        { restaurant_id: restaurantId, key: KEY, value },
        { onConflict: "restaurant_id,key" },
      );
    if (error) {
      console.error("[RIDER PAYMENT] save failed", error);
      return { ok: false, error: "Failed to save rider payment." };
    }
    return {
      ok: true,
      config: {
        mode,
        fixedAmount,
        percent,
        salary,
        updatedAt: value.updated_at,
      },
    };
  } catch {
    return { ok: false, error: "Failed to save rider payment." };
  }
}
