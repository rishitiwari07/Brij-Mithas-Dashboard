"use server";

import { deleteFile } from "@/lib/r2";
import { prepareImageUpload } from "@/lib/image/prepare-image-upload";
import { uploadPreparedImageToR2 } from "@/lib/image/r2-image-storage";
import { requirePageEdit, requirePageLevel } from "@/lib/require-access";
import { createClient } from "@/lib/supabase/server";
import {
  MAX_MEDIA_BYTES,
  MIN_BANNER_HEIGHT,
  MIN_BANNER_WIDTH,
  validateMediaFile,
} from "@/lib/home-banners-shared";
import {
  SECTION3_SETTINGS_KEY,
  normalizeSection3Settings,
  type Section3Settings,
} from "@/lib/section-3-shared";

const TABLE = "promotional_banners";
const R2_PREFIX = "promotional-banners";

export interface PromotionalBanner {
  id: string;
  name: string;
  offer_text: string;
  image_url: string;
  object_key: string;
  file_name: string;
  file_size: number;
  mime_type: string;
  display_order: number;
  is_active: boolean;
  /** True when the banner shows on every tab (legacy default). */
  assign_all_tabs?: boolean;
  /** Specific tab ids this banner is assigned to (ignored when all-tabs). */
  tab_ids?: string[];
  created_at: string;
  updated_at: string;
}

export interface PromotionalBannerTab {
  id: string;
  name: string;
}

function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" && data ? data : null;
}

/** Object-key prefix that belongs to one restaurant (mirrors home-banners). */
function keyPrefixForRestaurant(restaurantId: string): string {
  return `${R2_PREFIX}/${restaurantId}/`;
}

function isKeyInRestaurant(key: string, restaurantId: string): boolean {
  return Boolean(key) && key.startsWith(keyPrefixForRestaurant(restaurantId));
}

/**
 * Loads every promotional banner of the caller's own restaurant, ordered by
 * `display_order`. Reads are scoped by RLS to the restaurant resolved from the
 * session — never from the browser.
 */
export async function listPromotionalBannersAction(): Promise<{
  ok: boolean;
  banners?: PromotionalBanner[];
  error?: string;
}> {
  try {
    await requirePageLevel("User App", "view");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from(TABLE)
    .select("*")
    .eq("restaurant_id", restaurantId)
    .order("display_order", { ascending: true });

  if (error) {
    console.error("[DB PROMOTIONAL BANNERS LIST FAILED]", error);
    return { ok: false, error: "Failed to load promotional banners." };
  }

  return { ok: true, banners: (data ?? []) as PromotionalBanner[] };
}

/**
 * Loads this restaurant's Home Screen Tabs for the banner assignment editor.
 */
export async function listPromotionalBannerTabsAction(): Promise<{
  ok: boolean;
  tabs?: PromotionalBannerTab[];
  error?: string;
}> {
  try {
    await requirePageLevel("User App", "view");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("home_tabs")
    .select("id,name")
    .eq("restaurant_id", restaurantId)
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) {
    return { ok: false, error: "Could not load your tabs." };
  }
  const tabs: PromotionalBannerTab[] = ((data ?? []) as Record<string, unknown>[])
    .flatMap((row) => {
      const id = typeof row.id === "string" ? row.id.trim() : "";
      if (!id) return [];
      return [{ id, name: typeof row.name === "string" ? row.name : "" }];
    });
  return { ok: true, tabs };
}

/** Reads the saved Section 3 auto-scroll settings. */
export async function getSection3SettingsAction(): Promise<{
  ok: boolean;
  settings?: Section3Settings;
  error?: string;
}> {
  try {
    await requirePageLevel("User App", "view");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("app_settings")
    .select("value")
    .eq("restaurant_id", restaurantId)
    .eq("key", SECTION3_SETTINGS_KEY)
    .maybeSingle();
  return {
    ok: true,
    settings: normalizeSection3Settings(
      data ? (data as { value?: unknown }).value : null
    ),
  };
}

/** Persists the Section 3 auto-scroll settings (validated interval). */
export async function saveSection3SettingsAction(
  input: unknown
): Promise<{ ok: boolean; settings?: Section3Settings; error?: string }> {
  try {
    await requirePageEdit("User App");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const settings = normalizeSection3Settings(input);
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("app_settings").upsert(
      {
        restaurant_id: restaurantId,
        key: SECTION3_SETTINGS_KEY,
        value: settings,
      },
      { onConflict: "restaurant_id,key" }
    );
    if (error) {
      console.error("[SECTION 3] settings save failed", error);
      return { ok: false, error: "Could not save the auto-scroll settings." };
    }
    return { ok: true, settings };
  } catch {
    return { ok: false, error: "Could not save the auto-scroll settings." };
  }
}

/**
 * Creates or updates one promotional banner. The optional image file (`file`
 * form field) is uploaded to the restaurant's own R2 prefix; when editing with
 * a new image, the previous object is deleted only after the row commit
 * succeeds. All fields are re-validated server-side and the restaurant id comes
 * from the session, never from the client.
 */
export async function savePromotionalBannerAction(
  formData: FormData
): Promise<{ ok: boolean; banner?: PromotionalBanner; error?: string }> {
  try {
    await requirePageEdit("User App");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  // The UI only collects the image and the active toggle; the rest is derived
  // server-side so the new banner still satisfies the data model. Edits keep
  // their stored name/offer/order unless the client explicitly sends new ones.
  const rawName = String(formData.get("name") ?? "").trim();
  const rawOfferText = String(formData.get("offer_text") ?? "").trim();

  const rawOrder = Number(formData.get("display_order"));
  const hasExplicitOrder = Number.isInteger(rawOrder) && rawOrder >= 0 && rawOrder <= 999;

  const isActive = String(formData.get("is_active")) === "true";
  const rawId = String(formData.get("id") ?? "").trim();
  const id = rawId || null;

  const supabase = await createClient();

  // Existing row values (edit mode) so partial payloads never wipe fields.
  let existingRow: { name?: string; offer_text?: string; display_order?: number } | null = null;
  if (id) {
    const { data: existing } = await supabase
      .from(TABLE)
      .select("name, offer_text, display_order")
      .eq("id", id)
      .eq("restaurant_id", restaurantId)
      .maybeSingle();
    existingRow = existing ?? null;
  }

  const name =
    rawName || existingRow?.name || `Banner ${new Date().toISOString().slice(0, 10)}`;
  const offerText =
    rawOfferText || existingRow?.offer_text || "";

  const file = formData.get("file");
  const hasNewFile = file instanceof File && file.size > 0;

  let fileError: string | null = null;
  if (hasNewFile) {
    fileError = validateMediaFile({ type: file.type, size: file.size });
    if (!fileError && file.type === "image/gif") {
      fileError = "GIF files are not supported for promotional banners. Use JPG, PNG, WebP or AVIF.";
    }
  }
  if (fileError) return { ok: false, error: fileError };

  let displayOrder = hasExplicitOrder ? rawOrder : 0;
  if (!hasExplicitOrder) {
    if (id) {
      displayOrder =
        existingRow && typeof existingRow.display_order === "number"
          ? existingRow.display_order
          : 0;
    } else {
      const { data: maxRow } = await supabase
        .from(TABLE)
        .select("display_order")
        .eq("restaurant_id", restaurantId)
        .order("display_order", { ascending: false })
        .limit(1)
        .maybeSingle();
      displayOrder =
        maxRow && typeof maxRow.display_order === "number"
          ? maxRow.display_order + 1
          : 1;
    }
  }

  // Tab assignment fields (per-banner): all-tabs flag + explicit tab ids.
  const rawAllTabs = String(formData.get("assign_all_tabs") ?? "");
  const hasExplicitAllTabs = rawAllTabs === "true" || rawAllTabs === "false";
  const assignAllTabs = hasExplicitAllTabs ? rawAllTabs === "true" : true;

  let tabIds: string[] = [];
  const rawTabIds = formData.get("tab_ids");
  if (!assignAllTabs && typeof rawTabIds === "string" && rawTabIds.trim()) {
    try {
      const parsed = JSON.parse(rawTabIds);
      if (Array.isArray(parsed)) {
        tabIds = parsed
          .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
          .map((t) => t.trim());
      }
    } catch {
      return { ok: false, error: "The tab assignment is invalid." };
    }
  }

  // Every explicit tab id must belong to this restaurant.
  if (!assignAllTabs && tabIds.length > 0) {
    const unique = Array.from(new Set(tabIds));
    const { data: tabRows } = await supabase
      .from("home_tabs")
      .select("id")
      .eq("restaurant_id", restaurantId)
      .in("id", unique);
    const valid = new Set((tabRows ?? []).map((r) => String((r as { id: string }).id)));
    const missing = unique.filter((t) => !valid.has(t));
    if (missing.length > 0) {
      return {
        ok: false,
        error: "One of these tabs no longer exists. Refresh the page and try again.",
      };
    }
    tabIds = unique;
  }

  // Editing without a new image keeps the stored media untouched.
  if (id && !hasNewFile) {
    const { data, error } = await supabase
      .from(TABLE)
      .update({
        name,
        offer_text: offerText,
        display_order: displayOrder,
        is_active: isActive,
        assign_all_tabs: assignAllTabs,
        tab_ids: assignAllTabs ? [] : tabIds,
      })
      .eq("id", id)
      .eq("restaurant_id", restaurantId)
      .select("*")
      .maybeSingle();

    if (error || !data) {
      console.error("[DB PROMOTIONAL BANNER UPDATE FAILED]", error);
      return { ok: false, error: errorMessage(error, "Failed to save the banner. Please retry.") };
    }
    return { ok: true, banner: data as PromotionalBanner };
  }

  // New banner (or replacement image): upload to R2 first.
  let newKey: string | null = null;
  let newUrl = "";
  let newFileSize = 0;
  let newMime = "";
  let newFileName = "";
  let oldKey: string | null = null;

  if (hasNewFile) {
    const prepared = await prepareImageUpload(file, {
      maxInputBytes: MAX_MEDIA_BYTES.image,
      tooLargeMessage: "Image must be 3 MB or smaller.",
    });
    if (!prepared.ok) return { ok: false, error: prepared.error };

    if (
      prepared.image.originalWidth < MIN_BANNER_WIDTH ||
      prepared.image.originalHeight < MIN_BANNER_HEIGHT
    ) {
      return {
        ok: false,
        error: `Image must be at least ${MIN_BANNER_WIDTH}×${MIN_BANNER_HEIGHT}px.`,
      };
    }

    let stored;
    try {
      stored = await uploadPreparedImageToR2(
        keyPrefixForRestaurant(restaurantId),
        prepared.image
      );
    } catch (e) {
      console.error("[R2 PROMOTIONAL BANNER UPLOAD FAILED]", e);
      return { ok: false, error: "Image upload failed. Please try again." };
    }

    newKey = stored.key;
    newUrl = stored.url;
    newFileSize = stored.size;
    newMime = stored.mimeType;
    newFileName = stored.fileName;

    if (id) {
      const { data: existing } = await supabase
        .from(TABLE)
        .select("object_key")
        .eq("id", id)
        .eq("restaurant_id", restaurantId)
        .maybeSingle();
      oldKey =
        existing && typeof existing.object_key === "string"
          ? existing.object_key
          : null;
    }
  }

  const rowPayload = {
    name,
    offer_text: offerText,
    display_order: displayOrder,
    is_active: isActive,
    assign_all_tabs: assignAllTabs,
    tab_ids: assignAllTabs ? [] : tabIds,
    ...(hasNewFile
      ? {
          image_url: newUrl,
          object_key: newKey!,
          file_name: newFileName,
          file_size: newFileSize,
          mime_type: newMime,
        }
      : {}),
  };

  let result: { data: unknown; error: unknown };
  if (id) {
    result = await supabase
      .from(TABLE)
      .update(rowPayload)
      .eq("id", id)
      .eq("restaurant_id", restaurantId)
      .select("*")
      .maybeSingle();
  } else {
    result = await supabase
      .from(TABLE)
      .insert({ ...rowPayload, restaurant_id: restaurantId })
      .select("*")
      .single();
  }

  const { data, error } = result as {
    data: PromotionalBanner | null;
    error: { message?: string } | null;
  };

  if (error || !data) {
    console.error("[DB PROMOTIONAL BANNER SAVE FAILED]", error);
    if (hasNewFile && newKey) {
      await deleteFile(newKey).catch(() => {});
    }
    return { ok: false, error: errorMessage(error, "Failed to save the banner. Please retry.") };
  }

  // Only after a successful commit: remove the replaced image (owner-checked).
  if (oldKey && isKeyInRestaurant(oldKey, restaurantId) && oldKey !== newKey) {
    await deleteFile(oldKey).catch(() => {});
  }

  return { ok: true, banner: data };
}

/** Toggles a banner's active state (scoped to the caller's restaurant). */
export async function togglePromotionalBannerAction(
  id: string,
  active: boolean
): Promise<{ ok: boolean; error?: string }> {
  try {
    await requirePageEdit("User App");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from(TABLE)
    .update({ is_active: active })
    .eq("id", id)
    .eq("restaurant_id", restaurantId);

  if (error) {
    console.error("[DB PROMOTIONAL BANNER TOGGLE FAILED]", error);
    return { ok: false, error: "Failed to update the banner." };
  }
  return { ok: true };
}

/** Deletes a banner and its uploaded image (both owner-checked). */
export async function deletePromotionalBannerAction(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await requirePageEdit("User App");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from(TABLE)
    .select("object_key")
    .eq("id", id)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  const { error } = await supabase
    .from(TABLE)
    .delete()
    .eq("id", id)
    .eq("restaurant_id", restaurantId);

  if (error) {
    console.error("[DB PROMOTIONAL BANNER DELETE FAILED]", error);
    return { ok: false, error: "Failed to delete the banner." };
  }

  const objectKey = existing && typeof existing.object_key === "string"
    ? existing.object_key
    : "";
  if (objectKey && isKeyInRestaurant(objectKey, restaurantId)) {
    await deleteFile(objectKey).catch(() => {});
  }
  return { ok: true };
}

/**
 * Reassigns `display_order` 1..n to match the given id order. The array is the
 * only ordering input — ids that are not the caller's own rows are ignored by
 * RLS, so a mismatched request can never reorder another restaurant.
 */
export async function reorderPromotionalBannersAction(
  orderedIds: string[]
): Promise<{ ok: boolean; error?: string }> {
  try {
    await requirePageEdit("User App");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const supabase = await createClient();
  const updates = orderedIds.map((id, index) =>
    supabase
      .from(TABLE)
      .update({ display_order: index + 1 })
      .eq("id", id)
      .eq("restaurant_id", restaurantId)
  );

  const results = await Promise.all(updates);
  const failed = results.find((result) => result.error);
  if (failed) {
    console.error("[DB PROMOTIONAL BANNERS REORDER FAILED]", failed.error);
    return { ok: false, error: "Failed to reorder the banners." };
  }
  return { ok: true };
}
