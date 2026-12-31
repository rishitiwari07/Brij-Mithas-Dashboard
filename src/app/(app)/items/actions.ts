"use server";

import {
  createItem as dbCreateItem,
  updateItem as dbUpdateItem,
  deleteItem as dbDeleteItem,
  deleteItems as dbDeleteItems,
  toggleItemStock as dbToggleItemStock,
  createMenuCategory as dbCreateMenuCategory,
  updateMenuCategory as dbUpdateMenuCategory,
  deleteMenuCategory as dbDeleteMenuCategory,
  setItemsVisibility,
  setCategoriesVisibility,
  getItems,
} from "@/lib/supabase/items";
import { requirePageEdit } from "@/lib/require-access";

export { getItems };
import { deleteFile } from "@/lib/r2";
import { prepareImageUpload } from "@/lib/image/prepare-image-upload";
import { uploadPreparedImageToR2 } from "@/lib/image/r2-image-storage";
import { logPriceHistory, logUserHistory, getCurrentUserName } from "@/lib/supabase/logs";
import type { ItemImage, NewItemPayload } from "@/types/items";

// Items and Menu are separate pages with separate levels, and this one file
// serves both — so each action states the page it belongs to.

/** Matches the limits the Add product form advertises to the user. */
const MAX_IMAGE_BYTES = 1024 * 1024;

export type UploadItemImageResult =
  | { ok: true; image: ItemImage }
  | { ok: false; error: string };

/** Only objects this module created may be removed, never an arbitrary key. */
function isOwnImageKey(key: unknown): key is string {
  return (
    typeof key === "string" && key.startsWith("items/") && !key.includes("..")
  );
}

/**
 * Removes an object that was uploaded but not kept — the member deleted the tile
 * before saving. Best effort: an orphan in the bucket is harmless, whereas
 * failing the member's action over it would not be.
 */
export async function deleteItemImageAction(key: string) {
  await requirePageEdit("Items");
  if (!isOwnImageKey(key)) return;
  try {
    await deleteFile(key);
  } catch (error) {
    console.error("R2 image delete failed:", error);
  }
}

/**
 * Stores one product image in Cloudflare R2 and returns the object's public
 * URL, which is what `items.images` keeps. Failures come back as a result
 * rather than a thrown error so the form can show the reason (a thrown Server
 * Action error is masked in production builds).
 *
 * The file is validated and converted to WebP server-side; the browser's MIME
 * type and extension are ignored.
 */
export async function uploadItemImageAction(
  formData: FormData
): Promise<UploadItemImageResult> {
  await requirePageEdit("Items");

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "No image file was received." };
  }

  const prepared = await prepareImageUpload(file, {
    maxInputBytes: MAX_IMAGE_BYTES,
    tooLargeMessage: "Each image must be 1MB or smaller.",
  });
  if (!prepared.ok) return { ok: false, error: prepared.error };

  let stored;
  try {
    stored = await uploadPreparedImageToR2("items", prepared.image);
  } catch (error) {
    console.error("R2 image upload failed:", error);
    return { ok: false, error: "Image upload failed. Please try again." };
  }

  return {
    ok: true,
    image: { id: crypto.randomUUID(), url: stored.url, key: stored.key },
  };
}

export async function createItemAction(item: NewItemPayload) {
  await requirePageEdit("Items");
  const created = await dbCreateItem(item);
  const userName = await getCurrentUserName();
  logUserHistory({
    username: userName,
    action: "Created item",
    details: `Added "${item.name}" to catalog`,
  }).catch(() => {});
  return created;
}

export async function updateItemAction(
  id: string,
  updates: Partial<NewItemPayload>
) {
  await requirePageEdit("Items");

  // Fetch current item to compare prices before update.
  const supabase = await import("@/lib/supabase/server").then((m) =>
    m.createClient()
  );
  const { data: current } = await supabase
    .from("items")
    .select("name, price, mrp")
    .eq("id", id)
    .single();

  const updated = await dbUpdateItem(id, updates);

  // Log price changes if any price field was modified.
  if (current && (updates.price !== undefined || updates.mrp !== undefined)) {
    const userName = await getCurrentUserName();
    const priceChanged = updates.price !== undefined && updates.price !== current.price;
    const mrpChanged = updates.mrp !== undefined && updates.mrp !== current.mrp;

    if (priceChanged || mrpChanged) {
      logPriceHistory({
        item_name: current.name,
        shop_price_change: priceChanged
          ? `₹${current.price} → ₹${updates.price}`
          : `₹${current.price}`,
        offer_price_change: priceChanged
          ? `₹${current.price} → ₹${updates.price}`
          : `₹${current.price}`,
        mrp_change: mrpChanged
          ? `₹${current.mrp} → ₹${updates.mrp}`
          : `₹${current.mrp}`,
        updated_by: userName,
      }).catch(() => {});

      logUserHistory({
        username: userName,
        action: "Updated price",
        details: `${current.name} shop price ₹${current.price} → ₹${updates.price ?? current.price}`,
      }).catch(() => {});
    }
  }

  return updated;
}

export async function deleteItemAction(id: string) {
  await requirePageEdit("Items");

  // Fetch item name before deletion for logging.
  const supabase = await import("@/lib/supabase/server").then((m) =>
    m.createClient()
  );
  const { data: item } = await supabase
    .from("items")
    .select("name")
    .eq("id", id)
    .single();

  await dbDeleteItem(id);

  if (item) {
    const userName = await getCurrentUserName();
    logUserHistory({
      username: userName,
      action: "Deleted item",
      details: `Removed "${item.name}" from catalog`,
    }).catch(() => {});
  }
}

/** Bulk delete from the Items list — one statement, one permission check. */
export async function deleteItemsAction(ids: string[]) {
  await requirePageEdit("Items");
  const clean = Array.isArray(ids) ? ids.filter((id) => typeof id === "string" && id) : [];
  if (clean.length === 0) return;
  return dbDeleteItems(clean);
}

export async function toggleItemStockAction(id: string) {
  await requirePageEdit("Items");
  return dbToggleItemStock(id);
}

export async function createMenuCategoryAction(
  name: string,
  name_hi?: string,
  banner?: { image_url: string; banner_object_key: string } | null,
  visibility?: { tab_ids: string[] | null; city_ids: string[] | null }
) {
  await requirePageEdit("Menu");
  return dbCreateMenuCategory(name, name_hi, banner, visibility);
}

export async function updateMenuCategoryAction(
  id: string,
  updates: Partial<{
    name: string;
    name_hi: string | null;
    sort_order: number;
    is_active: boolean;
    image_url: string | null;
    banner_object_key: string | null;
    tab_ids: string[] | null;
    city_ids: string[] | null;
  }>
) {
  await requirePageEdit("Menu");
  return dbUpdateMenuCategory(id, updates);
}

/** Bulk tab/city assignment for selected products. */
export async function setItemsVisibilityAction(
  ids: string[],
  patch: { tab_ids?: string[] | null; city_ids?: string[] | null }
) {
  await requirePageEdit("Items");
  const clean = Array.isArray(ids)
    ? ids.filter((id) => typeof id === "string" && id)
    : [];
  if (clean.length === 0) return;
  return setItemsVisibility(clean, patch);
}

/** Bulk tab/city assignment for selected categories. */
export async function setCategoriesVisibilityAction(
  ids: string[],
  patch: { tab_ids?: string[] | null; city_ids?: string[] | null }
) {
  await requirePageEdit("Menu");
  const clean = Array.isArray(ids)
    ? ids.filter((id) => typeof id === "string" && id)
    : [];
  if (clean.length === 0) return;
  return setCategoriesVisibility(clean, patch);
}

export async function deleteMenuCategoryAction(id: string) {
  await requirePageEdit("Menu");
  return dbDeleteMenuCategory(id);
}

// ── Category Banner ──────────────────────────────────────────

const BANNER_MAX_BYTES = 1024 * 1024;

function isOwnBannerKey(key: unknown): key is string {
  return (
    typeof key === "string" &&
    key.startsWith("category-banners/") &&
    !key.includes("..")
  );
}

export type UploadCategoryBannerResult =
  | { ok: true; url: string; key: string }
  | { ok: false; error: string };

/**
 * Pre-upload banner for a category that doesn't exist yet.
 * Uses a temp prefix; the caller must move/re-key after creation,
 * or we just use the temp key as-is (R2 paths are flat, no move needed).
 */
export async function uploadMenuBannerAction(
  formData: FormData
): Promise<UploadCategoryBannerResult> {
  await requirePageEdit("Menu");

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "No image file was received." };
  }

  const prepared = await prepareImageUpload(file, {
    maxInputBytes: BANNER_MAX_BYTES,
    tooLargeMessage: "Banner must be 1MB or smaller.",
  });
  if (!prepared.ok) return { ok: false, error: prepared.error };

  let stored;
  try {
    stored = await uploadPreparedImageToR2("category-banners", prepared.image);
  } catch (error) {
    console.error("R2 menu banner upload failed:", error);
    return { ok: false, error: "Banner upload failed. Please try again." };
  }

  return { ok: true, url: stored.url, key: stored.key };
}

export async function uploadCategoryBannerAction(
  categoryId: string,
  formData: FormData
): Promise<UploadCategoryBannerResult> {
  await requirePageEdit("Menu");

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "No image file was received." };
  }

  const prepared = await prepareImageUpload(file, {
    maxInputBytes: BANNER_MAX_BYTES,
    tooLargeMessage: "Banner must be 1MB or smaller.",
  });
  if (!prepared.ok) return { ok: false, error: prepared.error };

  let stored;
  try {
    stored = await uploadPreparedImageToR2(
      `category-banners/${categoryId}`,
      prepared.image
    );
  } catch (error) {
    console.error("R2 category banner upload failed:", error);
    return { ok: false, error: "Banner upload failed. Please try again." };
  }

  return { ok: true, url: stored.url, key: stored.key };
}

export async function deleteCategoryBannerAction(key: string) {
  await requirePageEdit("Menu");
  if (!isOwnBannerKey(key)) return;
  try {
    await deleteFile(key);
  } catch (error) {
    console.error("R2 category banner delete failed:", error);
  }
}
