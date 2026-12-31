"use server";

import { createClient } from "@/lib/supabase/server";
import { currentPagePermissions, requirePageEdit } from "@/lib/require-access";
import { canViewPage } from "@/lib/page-access";
import {
  SECTION5_BANNER_SETTINGS_KEY,
  normalizeSection5BannerConfig,
  type Section5BannerConfig,
  type Section5TabRef,
} from "@/lib/section5-banner";
import { deleteFile, fileExists } from "@/lib/r2";
import { prepareImageUpload } from "@/lib/image/prepare-image-upload";
import { uploadPreparedImageToR2 } from "@/lib/image/r2-image-storage";
import { bannerKeyPrefixForRestaurant, isBannerKeyInRestaurant } from "@/lib/home-banners-shared";

const PAGE = "User App";
const SECTION5_IMAGE_PREFIX = "section5";

async function requirePageView(): Promise<void> {
  const permissions = await currentPagePermissions();
  if (!canViewPage(permissions, PAGE)) {
    throw new Error("You do not have access to this page.");
  }
}

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" && data ? data : null;
}

export async function getSection5InitAction(): Promise<{
  ok: boolean;
  config?: Section5BannerConfig | null;
  hasSavedConfig?: boolean;
  tabs?: Section5TabRef[];
  error?: string;
}> {
  try {
    await requirePageView();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "You do not have access to this page." };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  try {
    const supabase = await createClient();

    // The home-screen tabs power the assignment editor (non-fatal on failure).
    let tabs: Section5TabRef[] = [];
    const { data: tabRows } = await supabase
      .from("home_tabs")
      .select("id,name")
      .eq("restaurant_id", restaurantId)
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (Array.isArray(tabRows)) {
      tabs = tabRows.flatMap((row) => {
        const id = typeof row.id === "string" ? row.id.trim() : "";
        if (!id) return [];
        return [{ id, name: typeof row.name === "string" ? row.name : "" }];
      });
    }

    const { data, error } = await supabase
      .from("app_settings")
      .select("value")
      .eq("restaurant_id", restaurantId)
      .eq("key", SECTION5_BANNER_SETTINGS_KEY)
      .maybeSingle();
    if (error || !data) return { ok: true, config: null, hasSavedConfig: false, tabs };
    return {
      ok: true,
      config: normalizeSection5BannerConfig((data as { value?: unknown }).value),
      hasSavedConfig: true,
      tabs,
    };
  } catch {
    return { ok: true, config: null, hasSavedConfig: false };
  }
}

/**
 * Stages the Section 5 banner image (R2, under the restaurant's own prefix).
 * NO size limit — the only checks are that a file arrived and it looks like
 * an image by MIME type.
 */
export async function stageSection5ImageUploadAction(
  formData: FormData
): Promise<{ ok: boolean; staged?: { mediaUrl: string; objectKey: string }; error?: string }> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "You cannot change the Section 5 configuration." };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "No image file was received." };
  }
  if (!file.type.startsWith("image/")) {
    return { ok: false, error: "Only image files are supported (JPG, PNG, WebP, AVIF, GIF)." };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const prepared = await prepareImageUpload(file, { allowAnimation: true });
  if (!prepared.ok) return { ok: false, error: prepared.error };

  let stored;
  try {
    stored = await uploadPreparedImageToR2(
      `${bannerKeyPrefixForRestaurant(restaurantId)}${SECTION5_IMAGE_PREFIX}`,
      prepared.image
    );
  } catch (e) {
    console.error("[SECTION 5] image stage failed", e);
    return { ok: false, error: "Image upload failed. Please try again." };
  }

  return { ok: true, staged: { mediaUrl: stored.url, objectKey: stored.key } };
}

export async function discardStagedSection5ImageAction(
  objectKey: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "You cannot change the Section 5 configuration." };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }
  if (!isBannerKeyInRestaurant(objectKey ?? "", restaurantId)) {
    return { ok: false, error: "Invalid file reference." };
  }
  try {
    await deleteFile(objectKey);
  } catch (e) {
    console.error("[SECTION 5] discard failed", objectKey, e);
  }
  return { ok: true };
}

export async function saveSection5ConfigAction(
  input: unknown
): Promise<{ ok: boolean; config?: Section5BannerConfig; error?: string }> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "You cannot change the Section 5 configuration." };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const config = normalizeSection5BannerConfig(input);

  // Every tab-scoped banner needs at least one tab, and every referenced tab
  // id must belong to this restaurant (an empty selection must never be
  // silently published — the banner would show nowhere).
  const scopedIds = config.banners
    .filter((b) => !b.assignAllTabs)
    .flatMap((b) => b.tabIds);
  if (config.banners.some((b) => !b.assignAllTabs && b.tabIds.length === 0)) {
    return {
      ok: false,
      error: "Pick at least one tab for every tab-scoped banner, or switch it to all tabs.",
    };
  }
  const uniqueTabIds = Array.from(new Set(scopedIds));
  if (uniqueTabIds.length > 0) {
    const supabaseForTabs = await createClient();
    const { data: tabRows } = await supabaseForTabs
      .from("home_tabs")
      .select("id")
      .eq("restaurant_id", restaurantId)
      .in("id", uniqueTabIds);
    const valid = new Set((tabRows ?? []).map((r) => String((r as { id: string }).id)));
    if (uniqueTabIds.some((t) => !valid.has(t))) {
      return {
        ok: false,
        error: "One of these tabs no longer exists. Reload the page and try again.",
      };
    }
  }

  // Each banner's stored image must still exist and belong to this restaurant.
  for (const banner of config.banners) {
    if (banner.objectKey) {
      if (!isBannerKeyInRestaurant(banner.objectKey, restaurantId)) {
        return { ok: false, error: "The image reference is invalid." };
      }
      if (!(await fileExists(banner.objectKey))) {
        return { ok: false, error: "An image is no longer available. Upload it again." };
      }
    }
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.from("app_settings").upsert(
      { restaurant_id: restaurantId, key: SECTION5_BANNER_SETTINGS_KEY, value: config },
      { onConflict: "restaurant_id,key" }
    );
    if (error) {
      console.error("[SECTION 5] save failed", error);
      return { ok: false, error: "Could not save the Section 5 configuration. Please try again." };
    }
    return { ok: true, config };
  } catch {
    return { ok: false, error: "Could not save the Section 5 configuration. Please try again." };
  }
}
