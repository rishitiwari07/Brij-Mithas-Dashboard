"use server";

import { deleteFile } from "@/lib/r2";
import { prepareImageUpload } from "@/lib/image/prepare-image-upload";
import { uploadPreparedImageToR2 } from "@/lib/image/r2-image-storage";
import { requirePageEdit, requirePageLevel } from "@/lib/require-access";
import { createClient } from "@/lib/supabase/server";

const MAX_BYTES = 1024 * 1024; // 1MB
// One banner per slot (online / offline). Enforced here AND by the DB
// (unique index on banner_type) — never trust the frontend alone.
const MAX_BANNERS = 1;
const TABLE = "rider_home_banners";
const R2_PREFIX = "rider-home-banners";

export type RiderHomeBannerType = "online" | "offline";

export interface RiderHomeBanner {
  id: string;
  image_url: string;
  object_key: string;
  file_name: string;
  file_size: number;
  mime_type: string;
  display_order: number;
  is_active: boolean;
  banner_type: RiderHomeBannerType;
  created_at: string;
  updated_at: string;
}

function validateKey(key: string): void {
  if (!key) throw new Error("Missing R2 object key");
  if (key.startsWith("http")) throw new Error("Got URL instead of object key");
  if (!key.startsWith(`${R2_PREFIX}/`))
    throw new Error(`Key must be inside ${R2_PREFIX}/`);
}

async function safeDeleteR2(key: string): Promise<void> {
  validateKey(key);
  try {
    await deleteFile(key);
    console.log(`[R2 RIDER HOME BANNER DELETE] OK: ${key}`);
  } catch (e) {
    console.error(`[R2 RIDER HOME BANNER DELETE FAILED] Key: ${key}`, e);
    throw e;
  }
}

async function getBanners(): Promise<RiderHomeBanner[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from(TABLE)
    .select("*")
    .order("display_order", { ascending: true });
  return (data ?? []) as RiderHomeBanner[];
}

export async function getRiderHomeBannersAction(): Promise<{
  ok: boolean;
  banners?: RiderHomeBanner[];
  error?: string;
}> {
  await requirePageLevel("Rider App", "view");
  try {
    const banners = await getBanners();
    return { ok: true, banners };
  } catch {
    return { ok: false, error: "Failed to load banners." };
  }
}

export async function uploadRiderHomeBannerAction(
  type: RiderHomeBannerType,
  formData: FormData
): Promise<{ ok: boolean; banner?: RiderHomeBanner; error?: string }> {
  await requirePageEdit("Rider App");

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "No image file was received." };
  }

  const prepared = await prepareImageUpload(file, {
    maxInputBytes: MAX_BYTES,
    tooLargeMessage: "Image must be 1 MB or smaller.",
  });
  if (!prepared.ok) return { ok: false, error: prepared.error };

  const supabase = await createClient();
  const { count } = await supabase
    .from(TABLE)
    .select("*", { count: "exact", head: true })
    .eq("banner_type", type);

  if ((count ?? 0) >= MAX_BANNERS) {
    return {
      ok: false,
      error: `This slot already has a banner. Use Replace instead.`,
    };
  }

  let stored;
  try {
    stored = await uploadPreparedImageToR2(`${R2_PREFIX}/${type}`, prepared.image);
  } catch (e) {
    console.error("[R2 RIDER HOME BANNER UPLOAD FAILED]", e);
    return { ok: false, error: "Image upload failed. Please try again." };
  }

  const imageUrl = stored.url;
  const objectKey = stored.key;

  const { data, error } = await supabase
    .from(TABLE)
    .insert({
      image_url: imageUrl,
      object_key: objectKey,
      file_name: stored.fileName,
      file_size: stored.size,
      mime_type: stored.mimeType,
      display_order: count ?? 0,
      is_active: true,
      banner_type: type,
    })
    .select()
    .single();

  if (error) {
    console.error("[DB RIDER HOME BANNER INSERT FAILED]", error);
    await safeDeleteR2(objectKey).catch(() => {});
    if (error.code === "23505") {
      return { ok: false, error: "This slot already has a banner. Use Replace instead." };
    }
    return { ok: false, error: "Failed to save banner configuration." };
  }

  return { ok: true, banner: data as RiderHomeBanner };
}

export async function replaceRiderHomeBannerAction(
  bannerId: string,
  formData: FormData
): Promise<{ ok: boolean; banner?: RiderHomeBanner; error?: string }> {
  await requirePageEdit("Rider App");

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "No image file was received." };
  }

  const prepared = await prepareImageUpload(file, {
    maxInputBytes: MAX_BYTES,
    tooLargeMessage: "Image must be 1 MB or smaller.",
  });
  if (!prepared.ok) return { ok: false, error: prepared.error };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from(TABLE)
    .select("object_key, banner_type")
    .eq("id", bannerId)
    .single();

  if (!existing) {
    return { ok: false, error: "Banner not found." };
  }

  const oldKey = (existing as { object_key: string }).object_key;
  const type = (existing as { banner_type: RiderHomeBannerType }).banner_type;

  let stored;
  try {
    stored = await uploadPreparedImageToR2(`${R2_PREFIX}/${type}`, prepared.image);
  } catch (e) {
    console.error("[R2 RIDER HOME BANNER REPLACE UPLOAD FAILED]", e);
    return { ok: false, error: "Image upload failed. Please try again." };
  }

  const imageUrl = stored.url;
  const newKey = stored.key;

  const { data, error } = await supabase
    .from(TABLE)
    .update({
      image_url: imageUrl,
      object_key: newKey,
      file_name: stored.fileName,
      file_size: stored.size,
      mime_type: stored.mimeType,
      updated_at: new Date().toISOString(),
    })
    .eq("id", bannerId)
    .select()
    .single();

  if (error) {
    console.error("[DB RIDER HOME BANNER REPLACE FAILED]", error);
    await safeDeleteR2(newKey).catch(() => {});
    return { ok: false, error: "Failed to update banner." };
  }

  if (oldKey && oldKey !== newKey) {
    await safeDeleteR2(oldKey).catch((e) =>
      console.error("[R2 old rider home banner NOT deleted after replace]", oldKey, e)
    );
  }

  return { ok: true, banner: data as RiderHomeBanner };
}

export async function setRiderHomeBannerActiveAction(
  bannerId: string,
  isActive: boolean
): Promise<{ ok: boolean; banner?: RiderHomeBanner; error?: string }> {
  await requirePageEdit("Rider App");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from(TABLE)
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", bannerId)
    .select()
    .single();

  if (error || !data) {
    console.error("[DB RIDER HOME BANNER TOGGLE FAILED]", error);
    return { ok: false, error: "Failed to update banner status." };
  }

  return { ok: true, banner: data as RiderHomeBanner };
}

export async function deleteRiderHomeBannerAction(
  bannerId: string
): Promise<{ ok: boolean; error?: string }> {
  await requirePageEdit("Rider App");

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from(TABLE)
    .select("object_key")
    .eq("id", bannerId)
    .single();

  if (!existing) {
    return { ok: false, error: "Banner not found." };
  }

  const r2Key = (existing as { object_key: string }).object_key;

  const { error } = await supabase.from(TABLE).delete().eq("id", bannerId);

  if (error) {
    console.error("[DB RIDER HOME BANNER DELETE FAILED]", error);
    return { ok: false, error: "Failed to delete banner." };
  }

  await safeDeleteR2(r2Key).catch((e) =>
    console.error("[R2 rider home banner NOT deleted after DB delete]", r2Key, e)
  );

  return { ok: true };
}
