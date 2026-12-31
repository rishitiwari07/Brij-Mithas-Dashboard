"use server";

import { createClient } from "@/lib/supabase/server";
import { currentPagePermissions, requirePageEdit } from "@/lib/require-access";
import { canViewPage } from "@/lib/page-access";
import {
  SECTION7_BANNER_SETTINGS_KEY,
  normalizeSection7BannerConfig,
  section7AssignmentError,
  type Section7BannerConfig,
  type Section7BannerItem,
} from "@/lib/section7-banner";
import { deleteFile, fileExists } from "@/lib/r2";
import { prepareImageUpload } from "@/lib/image/prepare-image-upload";
import { uploadPreparedImageToR2 } from "@/lib/image/r2-image-storage";
import {
  bannerKeyPrefixForRestaurant,
  isBannerKeyInRestaurant,
} from "@/lib/home-banners-shared";

const PAGE = "User App";
const SECTION7_IMAGE_PREFIX = "section7";

/** A dashboard tab row (id + shown name), used by the single-select pills. */
export interface Section7TabRef {
  id: string;
  name: string;
}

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

/** This restaurant's saved Home Screen Tabs, in display order. */
async function loadTabs(restaurantId: string): Promise<Section7TabRef[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("home_tabs")
      .select("id,name")
      .eq("restaurant_id", restaurantId)
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) return [];
    return (data ?? []).flatMap((row) => {
      const raw = row as Record<string, unknown>;
      const id = typeof raw.id === "string" ? raw.id.trim() : "";
      if (!id) return [];
      return [{ id, name: typeof raw.name === "string" ? raw.name : "" }];
    });
  } catch {
    return [];
  }
}

export async function getSection7InitAction(): Promise<{
  ok: boolean;
  config?: Section7BannerConfig | null;
  hasSavedConfig?: boolean;
  tabs?: Section7TabRef[];
  error?: string;
}> {
  try {
    await requirePageView();
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "You do not have access to this page.",
    };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  try {
    const supabase = await createClient();

    // The home-screen tabs power the single-select assignment pills.
    const tabs = await loadTabs(restaurantId);

    const { data, error } = await supabase
      .from("app_settings")
      .select("value")
      .eq("restaurant_id", restaurantId)
      .eq("key", SECTION7_BANNER_SETTINGS_KEY)
      .maybeSingle();
    if (error || !data) {
      return { ok: true, config: null, hasSavedConfig: false, tabs };
    }
    return {
      ok: true,
      config: normalizeSection7BannerConfig((data as { value?: unknown }).value),
      hasSavedConfig: true,
      tabs,
    };
  } catch {
    return { ok: true, config: null, hasSavedConfig: false };
  }
}

/**
 * Stages a Section 7 banner image (R2, under the restaurant's own prefix).
 * No size limit — only that a file arrived and looks like an image.
 */
export async function stageSection7ImageUploadAction(
  formData: FormData
): Promise<{
  ok: boolean;
  staged?: { mediaUrl: string; objectKey: string };
  error?: string;
}> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "You cannot change the Section 7 configuration.",
    };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "No image file was received." };
  }
  if (!file.type.startsWith("image/")) {
    return {
      ok: false,
      error: "Only image files are supported (JPG, PNG, WebP, AVIF, GIF).",
    };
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
      `${bannerKeyPrefixForRestaurant(restaurantId)}${SECTION7_IMAGE_PREFIX}`,
      prepared.image
    );
  } catch (e) {
    console.error("[SECTION 7] image stage failed", e);
    return { ok: false, error: "Image upload failed. Please try again." };
  }

  return { ok: true, staged: { mediaUrl: stored.url, objectKey: stored.key } };
}

export async function discardStagedSection7ImageAction(
  objectKey: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "You cannot change the Section 7 configuration.",
    };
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
    console.error("[SECTION 7] discard failed", objectKey, e);
  }
  return { ok: true };
}

export async function saveSection7ConfigAction(
  input: unknown
): Promise<{ ok: boolean; config?: Section7BannerConfig; error?: string }> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "You cannot change the Section 7 configuration.",
    };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const tabs = await loadTabs(restaurantId);

  const config = normalizeSection7BannerConfig(input);

  // A banner is either on all tabs or on one or more valid tabs of this
  // restaurant; a tab can belong to only one banner (all-tabs banners don't
  // consume a tab).
  if (config.banners.some((b) => !b.assignAllTabs && b.tabIds.length === 0)) {
    return {
      ok: false,
      error: "Every banner needs at least one tab, or choose All tabs.",
    };
  }
  const assignmentError = section7AssignmentError(config, tabs.length);
  if (assignmentError) {
    return { ok: false, error: assignmentError };
  }
  const validTabIds = new Set(tabs.map((tab) => tab.id));
  if (
    config.banners.some(
      (banner) =>
        !banner.assignAllTabs &&
        banner.tabIds.some((tabId) => !validTabIds.has(tabId))
    )
  ) {
    return {
      ok: false,
      error: "One of these tabs no longer exists. Reload the page and try again.",
    };
  }

  // Each banner's stored image must still exist and belong to this restaurant.
  for (const banner of config.banners) {
    if (banner.objectKey) {
      if (!isBannerKeyInRestaurant(banner.objectKey, restaurantId)) {
        return { ok: false, error: "The image reference is invalid." };
      }
      if (!(await fileExists(banner.objectKey))) {
        return {
          ok: false,
          error: "An image is no longer available. Upload it again.",
        };
      }
    }
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.from("app_settings").upsert(
      {
        restaurant_id: restaurantId,
        key: SECTION7_BANNER_SETTINGS_KEY,
        value: config,
      },
      { onConflict: "restaurant_id,key" }
    );
    if (error) {
      console.error("[SECTION 7] save failed", error);
      return {
        ok: false,
        error: "Could not save the Section 7 configuration. Please try again.",
      };
    }
    return { ok: true, config };
  } catch {
    return {
      ok: false,
      error: "Could not save the Section 7 configuration. Please try again.",
    };
  }
}
