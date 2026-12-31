"use server";

import { requirePageEdit } from "@/lib/require-access";
import { createClient } from "@/lib/supabase/server";

const TABLE = "cities";

export interface City {
  id: string;
  name: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

async function listCities(): Promise<City[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from(TABLE)
    .select("*")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  return (data ?? []) as City[];
}

/** Every city (active + inactive) for dashboard pickers and management. */
export async function getCitiesAction(): Promise<{
  ok: boolean;
  cities?: City[];
  error?: string;
}> {
  try {
    return { ok: true, cities: await listCities() };
  } catch {
    return { ok: false, error: "Failed to load cities." };
  }
}

export async function createCityAction(
  name: string
): Promise<{ ok: boolean; city?: City; error?: string }> {
  await requirePageEdit("User App");
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, error: "City name is required." };

  try {
    const supabase = await createClient();
    const { count } = await supabase
      .from(TABLE)
      .select("*", { count: "exact", head: true });
    const { data, error } = await supabase
      .from(TABLE)
      .insert({ name: trimmed, sort_order: count ?? 0 })
      .select()
      .single();
    if (error) {
      if (error.code === "23505") {
        return { ok: false, error: `"${trimmed}" already exists.` };
      }
      return { ok: false, error: "Failed to create city." };
    }
    return { ok: true, city: data as City };
  } catch {
    return { ok: false, error: "Failed to create city." };
  }
}

export async function setCityActiveAction(
  id: string,
  isActive: boolean
): Promise<{ ok: boolean; city?: City; error?: string }> {
  await requirePageEdit("User App");
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from(TABLE)
      .update({ is_active: isActive, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single();
    if (error) return { ok: false, error: "Failed to update city." };
    return { ok: true, city: data as City };
  } catch {
    return { ok: false, error: "Failed to update city." };
  }
}

export async function renameCityAction(
  id: string,
  name: string
): Promise<{ ok: boolean; city?: City; error?: string }> {
  await requirePageEdit("User App");
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, error: "City name is required." };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from(TABLE)
      .update({ name: trimmed, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single();
    if (error) {
      if (error.code === "23505") {
        return { ok: false, error: `"${trimmed}" already exists.` };
      }
      return { ok: false, error: "Failed to rename city." };
    }
    return { ok: true, city: data as City };
  } catch {
    return { ok: false, error: "Failed to rename city." };
  }
}

export async function deleteCityAction(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  await requirePageEdit("User App");
  try {
    const supabase = await createClient();
    const { error } = await supabase.from(TABLE).delete().eq("id", id);
    if (error) return { ok: false, error: "Failed to delete city." };
    return { ok: true };
  } catch {
    return { ok: false, error: "Failed to delete city." };
  }
}
