"use server";

import { createClient } from "@/lib/supabase/server";
import { currentPagePermissions, requirePageEdit } from "@/lib/require-access";
import { canViewPage } from "@/lib/page-access";
import {
  SECTION4_CARDS_SETTINGS_KEY,
  SECTION4_MIN_CARDS,
  normalizeSection4CardsConfig,
  type Section4CardsConfig,
} from "@/lib/section4-cards";
import { deleteFile, fileExists } from "@/lib/r2";
import { prepareImageUpload } from "@/lib/image/prepare-image-upload";
import { uploadPreparedImageToR2 } from "@/lib/image/r2-image-storage";
import { bannerKeyPrefixForRestaurant, isBannerKeyInRestaurant } from "@/lib/home-banners-shared";

const PAGE = "User App";
const SECTION4_IMAGE_PREFIX = "section4";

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

/** A dashboard tab row (id + shown name), used by the per-card tab chips. */
export interface Section4Tab {
  id: string;
  name: string;
}

/** This restaurant's saved Home Screen Tabs, in display order. */
async function loadTabs(restaurantId: string): Promise<Section4Tab[]> {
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

export async function getSection4InitAction(): Promise<{
  ok: boolean;
  config?: Section4CardsConfig | null;
  hasSavedConfig?: boolean;
  tabs?: Section4Tab[];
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
    const tabs = await loadTabs(restaurantId);
    const { data, error } = await supabase
      .from("app_settings")
      .select("value")
      .eq("restaurant_id", restaurantId)
      .eq("key", SECTION4_CARDS_SETTINGS_KEY)
      .maybeSingle();
    if (error || !data) {
      return { ok: true, config: null, hasSavedConfig: false, tabs };
    }
    return {
      ok: true,
      config: normalizeSection4CardsConfig((data as { value?: unknown }).value),
      hasSavedConfig: true,
      tabs,
    };
  } catch {
    return { ok: true, config: null, hasSavedConfig: false };
  }
}

/**
 * Stages a Section 4 card image (R2, under the restaurant's own prefix).
 * NO size limit — the only checks are that a file arrived and it looks like
 * an image by MIME type.
 */
export async function stageSection4ImageUploadAction(
  formData: FormData
): Promise<{ ok: boolean; staged?: { mediaUrl: string; objectKey: string }; error?: string }> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "You cannot change the Section 4 configuration." };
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
      `${bannerKeyPrefixForRestaurant(restaurantId)}${SECTION4_IMAGE_PREFIX}`,
      prepared.image
    );
  } catch (e) {
    console.error("[SECTION 4] image stage failed", e);
    return { ok: false, error: "Image upload failed. Please try again." };
  }

  return { ok: true, staged: { mediaUrl: stored.url, objectKey: stored.key } };
}

export async function discardStagedSection4ImageAction(
  objectKey: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "You cannot change the Section 4 configuration." };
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
    console.error("[SECTION 4] discard failed", objectKey, e);
  }
  return { ok: true };
}

export async function saveSection4ConfigAction(
  input: unknown
): Promise<{ ok: boolean; config?: Section4CardsConfig; error?: string }> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "You cannot change the Section 4 configuration." };
  }

  const config = normalizeSection4CardsConfig(input);
  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  if (config.cards.length < SECTION4_MIN_CARDS) {
    return {
      ok: false,
      error: `At least ${SECTION4_MIN_CARDS} cards are required.`,
    };
  }

  for (const card of config.cards) {
    if (card.objectKey && !isBannerKeyInRestaurant(card.objectKey, restaurantId)) {
      return { ok: false, error: `The image reference for "${card.title}" is invalid.` };
    }
    if (card.objectKey && !(await fileExists(card.objectKey))) {
      return { ok: false, error: `The image for "${card.title}" is no longer available. Upload it again.` };
    }
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.from("app_settings").upsert(
      { restaurant_id: restaurantId, key: SECTION4_CARDS_SETTINGS_KEY, value: config },
      { onConflict: "restaurant_id,key" }
    );
    if (error) {
      console.error("[SECTION 4] save failed", error);
      return { ok: false, error: "Could not save the Section 4 configuration. Please try again." };
    }
    return { ok: true, config };
  } catch {
    return { ok: false, error: "Could not save the Section 4 configuration. Please try again." };
  }
}
