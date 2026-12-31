"use server";

import { createClient } from "@/lib/supabase/server";
import { requirePageEdit } from "@/lib/require-access";
import { PAGE_SIZE, type Paged } from "@/lib/pagination";
import { logUserHistory, getCurrentUserName } from "@/lib/supabase/logs";
import { recordTrash } from "@/lib/trash";
import type { Coupon, NewCouponPayload } from "@/types/items";

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" && data ? data : null;
}

export async function getCoupons(
  search?: string,
  type?: string,
  limit: number = PAGE_SIZE,
  offset: number = 0
): Promise<Paged<Coupon>> {
  const supabase = await createClient();
  let query = supabase
    .from("coupons")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false });

  if (search) {
    const q = search;
    query = query.or(`title.ilike.%${q}%,code.ilike.%${q}%`);
  }
  if (type && type !== "All") {
    query = query.eq("type", type);
  }

  query = query.range(offset, offset + limit - 1);

  const { data, error, count } = await query;
  if (error) throw error;
  return { rows: (data ?? []) as Coupon[], total: count ?? 0 };
}

export async function createCoupon(coupon: NewCouponPayload): Promise<Coupon> {
  await requirePageEdit("Coupons");
  const supabase = await createClient();
  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    throw new Error("Your restaurant could not be resolved.");
  }
  const normalizedCode = coupon.code.trim().toUpperCase();
  const { data, error } = await supabase
    .from("coupons")
    .insert({
      ...coupon,
      restaurant_id: restaurantId,
      title: coupon.title.trim(),
      code: normalizedCode,
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error(`Coupon code "${normalizedCode}" already exists.`);
    }
    throw error;
  }

  const userName = await getCurrentUserName();
  logUserHistory({
    username: userName,
    action: "Created coupon",
    details: `Added coupon "${coupon.code}"`,
  }).catch(() => {});

  return data as Coupon;
}

export async function updateCoupon(
  id: string,
  updates: Partial<NewCouponPayload>
): Promise<Coupon> {
  await requirePageEdit("Coupons");
  const supabase = await createClient();
  const patch: Record<string, unknown> = {
    ...updates,
    updated_at: new Date().toISOString(),
  };
  if (typeof updates.title === "string") patch.title = updates.title.trim();
  if (typeof updates.code === "string") patch.code = updates.code.trim().toUpperCase();
  const { data, error } = await supabase
    .from("coupons")
    .update(patch)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error("Another offer already uses this coupon code.");
    }
    throw error;
  }
  return data as Coupon;
}

export async function deleteCoupon(id: string): Promise<void> {
  await requirePageEdit("Coupons");
  const supabase = await createClient();

  // Snapshot the full row before deletion so it can be restored from Trash.
  const { data: coupon } = await supabase
    .from("coupons")
    .select("*")
    .eq("id", id)
    .single();

  if (coupon) {
    await recordTrash({
      entityType: "coupons",
      entityId: id,
      row: coupon as Record<string, unknown>,
    });
  }

  const { error } = await supabase.from("coupons").delete().eq("id", id);
  if (error) throw error;

  if (coupon) {
    const userName = await getCurrentUserName();
    logUserHistory({
      username: userName,
      action: "Deleted coupon",
      details: `Removed coupon "${coupon.code}"`,
    }).catch(() => {});
  }
}

export async function toggleCouponActive(id: string): Promise<Coupon> {
  await requirePageEdit("Coupons");
  const supabase = await createClient();

  const { data: coupon, error: fetchError } = await supabase
    .from("coupons")
    .select("is_active")
    .eq("id", id)
    .single();

  if (fetchError) throw fetchError;

  const { data, error: updateError } = await supabase
    .from("coupons")
    .update({ is_active: !coupon.is_active })
    .eq("id", id)
    .select()
    .single();

  if (updateError) throw updateError;
  return data as Coupon;
}
