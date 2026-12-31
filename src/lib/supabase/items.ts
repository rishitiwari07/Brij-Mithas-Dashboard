import { createClient } from "@/lib/supabase/server";
import { PAGE_SIZE, type Paged } from "@/lib/pagination";
import type { Item, MenuItem, NewItemPayload } from "@/types/items";
import engine from "@/lib/redis/cache-engine";
import { RD_TTL } from "@/lib/redis/cache-ttl";
import { filterHash } from "@/lib/redis/cache-keys";
import { invalidateCatalog } from "@/lib/redis/invalidate";

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" ? data : null;
}

/** Rows plus the exact count of the whole filtered dataset, in one RLS query. */
export async function getItems(
  categoryId?: string,
  search?: string,
  limit: number = PAGE_SIZE,
  offset: number = 0
): Promise<Paged<Item>> {
  const restaurantId = await currentRestaurantId();
  const loader = async (): Promise<Paged<Item>> => {
    const supabase = await createClient();

    let query = supabase
      .from("items")
      .select("*, category:menu_categories(*)", { count: "exact" })
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (categoryId) {
      query = query.eq("category_id", categoryId);
    }
    if (search) {
      const q = search;
      query = query.or(`name.ilike.%${q}%,description.ilike.%${q}%`);
    }

    query = query.range(offset, offset + limit - 1);

    const { data, error, count } = await query;
    if (error) throw error;
    return { rows: (data ?? []) as Item[], total: count ?? 0 };
  };

  if (!restaurantId) return loader();
  return engine.cached({
    restaurantId,
    resource: "products",
    ttl: RD_TTL.productCatalog,
    parts: [categoryId ?? "_", filterHash({ search: search ?? "", limit, offset })],
    load: loader,
  });
}

export async function getItem(id: string): Promise<Item | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("items")
    .select("*, category:menu_categories(*)")
    .eq("id", id)
    .single();

  if (error) throw error;
  return data as Item;
}

export async function createItem(item: NewItemPayload): Promise<Item> {
  const supabase = await createClient();
  const rid = await currentRestaurantId();
  const { data, error } = await supabase
    .from("items")
    .insert(rid ? { ...item, restaurant_id: rid } : item)
    .select("*, category:menu_categories(*)")
    .single();

  if (error) throw error;
  if (rid) void invalidateCatalog(rid);
  return data as Item;
}

export async function updateItem(
  id: string,
  updates: Partial<NewItemPayload>
): Promise<Item> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("items")
    .update(updates)
    .eq("id", id)
    .select("*, category:menu_categories(*)")
    .single();

  if (error) throw error;
  const rid = await currentRestaurantId();
  if (rid) void invalidateCatalog(rid);
  return data as Item;
}

export async function deleteItem(id: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("items").delete().eq("id", id);
  if (error) throw error;
  const rid = await currentRestaurantId();
  if (rid) void invalidateCatalog(rid);
}

/** Removes several items in one statement — used by the Items bulk delete. */
export async function deleteItems(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const supabase = await createClient();
  const { error } = await supabase.from("items").delete().in("id", ids);
  if (error) throw error;
  const rid = await currentRestaurantId();
  if (rid) void invalidateCatalog(rid);
}

export async function toggleItemStock(id: string): Promise<Item> {
  const supabase = await createClient();

  const { data: item, error: fetchError } = await supabase
    .from("items")
    .select("in_stock, stock_qty")
    .eq("id", id)
    .single();

  if (fetchError) throw fetchError;

  const { data, error: updateError } = await supabase
    .from("items")
    .update({
      in_stock: !item.in_stock,
      stock_qty: item.in_stock ? 0 : 50,
    })
    .eq("id", id)
    .select("*, category:menu_categories(*)")
    .single();

  if (updateError) throw updateError;
  const rid = await currentRestaurantId();
  if (rid) void invalidateCatalog(rid);
  return data as Item;
}

export async function getMenuCategories(): Promise<MenuItem[]> {
  const restaurantId = await currentRestaurantId();
  const loader = async (): Promise<MenuItem[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("menu_categories")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (error) throw error;
    return data as MenuItem[];
  };

  if (!restaurantId) return loader();
  return engine.cached({
    restaurantId,
    resource: "categories",
    ttl: RD_TTL.categories,
    load: loader,
  });
}

export async function createMenuCategory(
  name: string,
  name_hi?: string,
  banner?: { image_url: string; banner_object_key: string } | null,
  visibility?: { tab_ids: string[] | null; city_ids: string[] | null }
): Promise<MenuItem> {
  const supabase = await createClient();

  const { count } = await supabase
    .from("menu_categories")
    .select("*", { count: "exact", head: true });

  const { data, error } = await supabase
    .from("menu_categories")
    .insert({
      name,
      name_hi: name_hi || null,
      sort_order: (count || 0) + 1,
      image_url: banner?.image_url ?? null,
      banner_object_key: banner?.banner_object_key ?? null,
      tab_ids: visibility?.tab_ids ?? null,
      city_ids: visibility?.city_ids ?? null,
    })
    .select()
    .single();

  if (error) throw error;
  const rid = await currentRestaurantId();
  if (rid) void invalidateCatalog(rid);
  return data as MenuItem;
}

export async function updateMenuCategory(
  id: string,
  updates: Partial<
    Pick<
      MenuItem,
      | "name"
      | "name_hi"
      | "sort_order"
      | "is_active"
      | "image_url"
      | "banner_object_key"
      | "tab_ids"
      | "city_ids"
    >
  >
): Promise<MenuItem> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("menu_categories")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  const rid = await currentRestaurantId();
  if (rid) void invalidateCatalog(rid);
  return data as MenuItem;
}

export async function deleteMenuCategory(id: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("menu_categories")
    .delete()
    .eq("id", id);
  if (error) throw error;
  const rid = await currentRestaurantId();
  if (rid) void invalidateCatalog(rid);
}

/** Bulk tab/city assignment for selected products — one statement. */
export async function setItemsVisibility(
  ids: string[],
  patch: { tab_ids?: string[] | null; city_ids?: string[] | null }
): Promise<void> {
  if (ids.length === 0) return;
  const supabase = await createClient();
  const { error } = await supabase.from("items").update(patch).in("id", ids);
  if (error) throw error;
  const rid = await currentRestaurantId();
  if (rid) void invalidateCatalog(rid);
}

/** Bulk tab/city assignment for selected categories — one statement. */
export async function setCategoriesVisibility(
  ids: string[],
  patch: { tab_ids?: string[] | null; city_ids?: string[] | null }
): Promise<void> {
  if (ids.length === 0) return;
  const supabase = await createClient();
  const { error } = await supabase
    .from("menu_categories")
    .update(patch)
    .in("id", ids);
  if (error) throw error;
  const rid = await currentRestaurantId();
  if (rid) void invalidateCatalog(rid);
}
