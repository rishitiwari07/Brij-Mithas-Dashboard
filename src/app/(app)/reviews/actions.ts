"use server";

import { createClient } from "@/lib/supabase/server";
import { requirePageEdit } from "@/lib/require-access";
import { recordTrash } from "@/lib/trash";
import type { Review } from "@/types/items";

export async function getReviews(): Promise<Review[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reviews")
    .select("*")
    .eq("is_active", true)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data as Review[];
}

export async function deleteReview(id: string): Promise<void> {
  await requirePageEdit("Ratings");
  const supabase = await createClient();

  // Snapshot the full row before deletion so it can be restored from Trash.
  const { data: review } = await supabase.from("reviews").select("*").eq("id", id).single();
  if (review) {
    await recordTrash({
      entityType: "reviews",
      entityId: id,
      row: review as Record<string, unknown>,
    });
  }

  const { error } = await supabase.from("reviews").delete().eq("id", id);
  if (error) throw error;
}
