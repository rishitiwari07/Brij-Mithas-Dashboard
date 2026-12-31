"use server";

import { deleteFile, fileExists, listFiles } from "@/lib/r2";
import { prepareImageUpload } from "@/lib/image/prepare-image-upload";
import { uploadPreparedImageToR2 } from "@/lib/image/r2-image-storage";
import { requirePageEdit, requirePageLevel } from "@/lib/require-access";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import {
  CAROUSEL_INTERVALS,
  DEFAULT_HERO_COLOR,
  MAX_BANNERS,
  MAX_MEDIA_BYTES,
  MEDIA_TYPES,
  MIN_BANNER_HEIGHT,
  MIN_BANNER_WIDTH,
  bannerKeyPrefixForRestaurant,
  isBannerKeyInRestaurant,
  mediaMimeMatches,
  mediaTypeFromMime,
  normalizeCarouselSettings,
  normalizeHexColor,
  validateMediaFile,
  type CarouselSettings,
  type HeroConfig,
  type HomeBanner,
  type MediaType,
  type SaveBannerInput,
  type SaveHeroInput,
  type SaveMediaInput,
  type StagedMedia,
} from "@/lib/home-banners-shared";
import { type HomeTabRow } from "@/lib/home-tabs";

const TABLE = "home_banners";
const HERO_TABLE = "home_hero_settings";
const TAB_CONFIG_TABLE = "home_tab_configs";

/** All env vars the R2/Cloudflare storage helper needs (see `src/lib/r2.ts`). */
const R2_REQUIRED_ENV = [
  "R2_ENDPOINT",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
  "R2_PUBLIC_URL",
] as const;

function missingR2Env(): string[] {
  return R2_REQUIRED_ENV.filter((key) => !process.env[key]);
}

function r2Configured(): boolean {
  return missingR2Env().length === 0;
}

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" && data ? data : null;
}

function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

const EMPTY_HERO: HeroConfig = {
  mediaType: "color",
  colorHex: DEFAULT_HERO_COLOR,
  tabColor: "",
  tabsTextColor: "",
  locationIconColor: "",
  locationTextColor: "",
  iconButtonsColor: "",
  mediaUrl: "",
  objectKey: null,
  fileName: "",
  fileSize: 0,
  mimeType: "",
};

function heroFromRow(row: Record<string, unknown> | null | undefined): HeroConfig {
  if (!row) return EMPTY_HERO;
  // Accept both DB column names (SELECT *) and the save RPC's JSON keys.
  const mediaTypeRaw =
    (row.media_type ?? row.type ?? "color") as HeroConfig["mediaType"];
  const mediaType = MEDIA_TYPES.includes(mediaTypeRaw)
    ? mediaTypeRaw
    : "color";
  const colorRaw = (row.background_color ?? row.color ?? "") as string;
  const colorHex = normalizeHexColor(String(colorRaw)) ?? DEFAULT_HERO_COLOR;
  const tabColorRaw = (row.tab_color ?? row.tabColor ?? "") as string;
  const tabColor = normalizeHexColor(String(tabColorRaw)) ?? "";
  const tabsTextColorRaw =
    (row.tabs_text_color ?? row.tabsTextColor ?? "") as string;
  const tabsTextColor = normalizeHexColor(String(tabsTextColorRaw)) ?? "";
  const locationIconColorRaw =
    (row.location_icon_color ?? row.locationIconColor ?? "") as string;
  const locationIconColor = normalizeHexColor(String(locationIconColorRaw)) ?? "";
  const locationTextColorRaw =
    (row.location_text_color ?? row.locationTextColor ?? "") as string;
  const locationTextColor = normalizeHexColor(String(locationTextColorRaw)) ?? "";
  const iconButtonsColorRaw =
    (row.icon_buttons_color ?? row.iconButtonsColor ?? "") as string;
  const iconButtonsColor = normalizeHexColor(String(iconButtonsColorRaw)) ?? "";
  const mediaUrl = typeof row.media_url === "string" ? row.media_url : "";
  const objectKey =
    typeof row.object_key === "string" && row.object_key ? row.object_key : null;
  return {
    mediaType,
    colorHex,
    tabColor,
    tabsTextColor,
    locationIconColor,
    locationTextColor,
    iconButtonsColor,
    mediaUrl,
    objectKey,
    fileName: typeof row.file_name === "string" ? row.file_name : "",
    fileSize: typeof row.file_size === "number" ? row.file_size : 0,
    mimeType: typeof row.mime_type === "string" ? row.mime_type : "",
  };
}

export interface HomeConfig {
  hero: HeroConfig;
  banners: HomeBanner[];
  /** The restaurant's tabs (dynamic sources for per-tab carousel rows). */
  tabs?: HomeTabRow[];
  /** Per-tab carousel settings (tabId null = global default). */
  carouselSettings?: CarouselSettingsEntry[];
}

export interface CarouselSettingsEntry {
  tabId: string | null;
  settings: CarouselSettings;
}

/**
 * One tab's own hero + banner override (`home_tab_configs`). When a tab has a
 * config, the customer app uses it instead of the global hero/banners.
 */
export interface HomeTabConfig {
  tabId: string;
  hero: HeroConfig;
  banner: HomeBanner | null;
}

/** Maps a `home_tab_configs` row's `banner_*` columns to a `HomeBanner`. */
function tabBannerFromRow(
  row: Record<string, unknown> | null | undefined
): HomeBanner | null {
  if (!row) return null;
  const rawType = (row.banner_media_type ?? "") as string;
  if (!rawType) return null;
  const type = MEDIA_TYPES.includes(rawType as MediaType)
    ? (rawType as MediaType)
    : "image";
  return {
    id: String(row.tab_id ?? ""),
    image_url: (row.banner_image_url ?? "") as string,
    object_key: ((row.banner_object_key ?? "") as string) || "",
    file_name: (row.banner_file_name ?? "") as string,
    file_size: Number(row.banner_file_size ?? 0),
    mime_type: (row.banner_mime_type ?? "") as string,
    display_order: 0,
    is_active: row.banner_is_active !== false,
    media_type: type,
    color_hex: (row.banner_color_hex as string | null) || null,
    created_at: "",
    updated_at: "",
  };
}

/** Maps the save RPC's returned banner object to a `HomeBanner`. */
function tabBannerFromJson(
  raw: Record<string, unknown> | null | undefined,
  tabId: string
): HomeBanner | null {
  if (!raw) return null;
  const rawType = (raw.media_type ?? "") as string;
  if (!rawType) return null;
  const type = MEDIA_TYPES.includes(rawType as MediaType)
    ? (rawType as MediaType)
    : "image";
  return {
    id: tabId,
    image_url: (raw.image_url ?? "") as string,
    object_key: ((raw.object_key ?? "") as string) || "",
    file_name: (raw.file_name ?? "") as string,
    file_size: Number(raw.file_size ?? 0),
    mime_type: (raw.mime_type ?? "") as string,
    display_order: 0,
    is_active: raw.is_active !== false,
    media_type: type,
    color_hex: (raw.color_hex as string | null) || null,
    created_at: "",
    updated_at: "",
  };
}

/**
 * Loads the saved home configuration (hero + banners) for the caller's own
 * restaurant. Reads are scoped by RLS to the restaurant resolved from the
 * session — never from the browser.
 */
export async function getHomeConfigAction(): Promise<{
  ok: boolean;
  config?: HomeConfig;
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

  const { data: banners } = await supabase
    .from(TABLE)
    .select("*")
    .eq("restaurant_id", restaurantId)
    .order("display_order", { ascending: true });

  const { data: hero } = await supabase
    .from(HERO_TABLE)
    .select("*")
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  // Dynamic tabs — the source for per-tab carousel rows.
  const { data: tabs } = await supabase
    .from("home_tabs")
    .select("id,name,emoji,display_order,color,city_ids")
    .eq("restaurant_id", restaurantId)
    .order("display_order", { ascending: true });

  // Per-tab carousel settings (tab_id null = global default).
  const { data: carouselRows } = await supabase
    .from("home_tab_carousel_settings")
    .select("tab_id,auto_slide_enabled,slide_interval_seconds,infinite_loop,show_indicators")
    .eq("restaurant_id", restaurantId);

  const carouselSettings: CarouselSettingsEntry[] = (carouselRows ?? []).map(
    (row) => ({
      tabId: row.tab_id ? String(row.tab_id) : null,
      settings: normalizeCarouselSettings({
        autoSlideEnabled: row.auto_slide_enabled,
        slideIntervalSeconds: row.slide_interval_seconds,
        infiniteLoop: row.infinite_loop,
        showIndicators: row.show_indicators,
      }),
    })
  );

  const bannerRows = (banners ?? []) as Record<string, unknown>[];
  const savedBanners: HomeBanner[] = bannerRows.map((row) => ({
    id: String(row.id ?? ""),
    image_url: String(row.image_url ?? ""),
    object_key: String(row.object_key ?? ""),
    file_name: String(row.file_name ?? ""),
    file_size: Number(row.file_size ?? 0),
    mime_type: String(row.mime_type ?? ""),
    display_order: Number(row.display_order ?? 0),
    is_active: row.is_active !== false,
    media_type: (row.media_type as MediaType) ?? "image",
    color_hex: (row.color_hex as string | null) ?? null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  }));

  return {
    ok: true,
    config: {
      hero: heroFromRow(hero as Record<string, unknown> | null),
      banners: savedBanners,
      tabs: (tabs ?? []) as HomeTabRow[],
      carouselSettings,
    },
  };
}

/**
 * Uploads media (image or GIF) to the restaurant's own R2 prefix and returns
 * a staged descriptor. NOTHING is written to the database here — the media
 * only becomes part of the customer app config when the admin clicks Save
 * Changes and `saveHomeConfigAction` commits it. A failed storage operation
 * never reports success.
 */
export async function stageHomeMediaUploadAction(
  formData: FormData
): Promise<{ ok: boolean; staged?: StagedMedia; error?: string }> {
  try {
    await requirePageEdit("User App");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "No media file was received." };
  }

  const fileError = validateMediaFile({ type: file.type, size: file.size });
  if (fileError) return { ok: false, error: fileError };

  const declaredType = mediaTypeFromMime(file.type);
  if (!declaredType || declaredType === "color") {
    return { ok: false, error: "Unsupported media format." };
  }

  const missingEnv = missingR2Env();
  if (missingEnv.length > 0) {
    return {
      ok: false,
      error: `Media storage is not configured (missing ${missingEnv.join(", ")}). Contact the platform team.`,
    };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  // The actual format decides what is stored. Static JPG/PNG/WebP/AVIF become
  // WebP; GIF is kept as-is so animation and timing are never destroyed.
  const prepared = await prepareImageUpload(file, {
    maxInputBytes: MAX_MEDIA_BYTES[declaredType as Exclude<MediaType, "color">],
    allowAnimation: true,
  });
  if (!prepared.ok) return { ok: false, error: prepared.error };

  const image = prepared.image;
  const mediaType: MediaType = image.mimeType === "image/gif" ? "gif" : "image";

  // Dimension validation for static images, measured server-side from the
  // actual bytes (the client's width/height are advisory only).
  if (mediaType === "image") {
    if (
      image.originalWidth < MIN_BANNER_WIDTH ||
      image.originalHeight < MIN_BANNER_HEIGHT
    ) {
      return {
        ok: false,
        error: `Image must be at least ${MIN_BANNER_WIDTH}×${MIN_BANNER_HEIGHT}px.`,
      };
    }
  }

  let stored;
  try {
    stored = await uploadPreparedImageToR2(
      bannerKeyPrefixForRestaurant(restaurantId),
      image
    );
  } catch (e) {
    console.error("[R2 HOME MEDIA STAGE UPLOAD FAILED]", e);
    return { ok: false, error: "Media upload failed. Please try again." };
  }

  return {
    ok: true,
    staged: {
      mediaType,
      objectKey: stored.key,
      mediaUrl: stored.url,
      fileName: stored.fileName,
      fileSize: stored.size,
      mimeType: stored.mimeType,
    },
  };
}

/**
 * Immediately deletes a staged (unsaved) upload that the admin removed from
 * their draft. Only keys under the caller's own restaurant prefix are ever
 * deleted. Saved media files are NOT touched here — they are only deleted
 * after a successful save commit.
 */
export async function discardStagedMediaAction(
  objectKey: string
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

  if (!isBannerKeyInRestaurant(objectKey ?? "", restaurantId)) {
    return { ok: false, error: "Invalid file reference." };
  }

  if (!r2Configured()) {
    return { ok: true }; // Nothing staged could exist without storage.
  }

  try {
    await deleteFile(objectKey);
  } catch (e) {
    console.error("[R2 HOME MEDIA STAGED DISCARD FAILED]", objectKey, e);
    // Best effort: the draft change is still valid; the orphaned object is
    // cleaned up by the post-save garbage collection.
  }

  return { ok: true };
}

function validStagedMedia(input: SaveMediaInput, key: string): string | null {
  if (
    !isBannerKeyInRestaurant(input.objectKey ?? "", key) ||
    !input.mediaUrl ||
    !input.fileName
  ) {
    return "Media has invalid upload details.";
  }
  const fileError = validateMediaFile({
    type: input.mimeType ?? "",
    size: input.fileSize ?? 0,
  });
  if (fileError) return fileError;
  if (!mediaMimeMatches(input.mediaType, input.mimeType ?? "")) {
    return "Media type does not match the uploaded file.";
  }
  return null;
}

/**
 * Builds the RPC hero payload, mirroring the server-side validation in
 * `save_home_config`. Returns an error message instead of a payload when
 * anything is invalid.
 */
async function buildRpcHeroPayload(
  hero: SaveHeroInput,
  restaurantId: string
): Promise<{ ok: boolean; payload?: Record<string, unknown>; error?: string }> {
  if (!hero || !MEDIA_TYPES.includes(hero.mediaType)) {
    return { ok: false, error: "Choose a hero media type." };
  }

  const rpcHero: Record<string, unknown> = { type: hero.mediaType };
  if (hero.mediaType === "color") {
    const color = normalizeHexColor(hero.colorHex ?? "");
    if (!color) {
      return { ok: false, error: "Enter a valid hero HEX color (e.g. #FFF8F0)." };
    }
    rpcHero.color = color;
  } else {
    const err = validStagedMedia(hero, restaurantId);
    if (err) return { ok: false, error: err };
    if (!(await fileExists(hero.objectKey!))) {
      return {
        ok: false,
        error: "The hero media is no longer available in storage. Upload it again.",
      };
    }
    rpcHero.object_key = hero.objectKey;
    rpcHero.media_url = hero.mediaUrl;
    rpcHero.file_name = hero.fileName;
    rpcHero.file_size = hero.fileSize;
    rpcHero.mime_type = hero.mimeType;
  }

  const optionalColors: Array<[string, string | undefined]> = [
    ["tab_color", hero.tabColor],
    ["tabs_text_color", hero.tabsTextColor],
    ["location_icon_color", hero.locationIconColor],
    ["location_text_color", hero.locationTextColor],
    ["icon_buttons_color", hero.iconButtonsColor],
  ];
  for (const [key, value] of optionalColors) {
    if (value === undefined || value === "") continue;
    const normalized = normalizeHexColor(value);
    if (!normalized) {
      return {
        ok: false,
        error: `Enter a valid ${key.replace(/_/g, " ")} HEX color.`,
      };
    }
    rpcHero[key] = normalized;
  }

  return { ok: true, payload: rpcHero };
}

/**
 * Builds the RPC payload for a tab's single banner (or null when the tab has
 * no banner). Mirrors the banner validation in `save_home_config`.
 */
async function buildRpcTabBannerPayload(
  banner: SaveBannerInput | null,
  restaurantId: string
): Promise<{
  ok: boolean;
  payload?: Record<string, unknown> | null;
  error?: string;
}> {
  if (!banner) return { ok: true, payload: null };
  if (!MEDIA_TYPES.includes(banner.mediaType)) {
    return { ok: false, error: "A banner has an invalid media type." };
  }

  if (banner.mediaType === "color") {
    const color = normalizeHexColor(banner.colorHex ?? "");
    if (!color) {
      return { ok: false, error: "A banner color must be a valid HEX color." };
    }
    return {
      ok: true,
      payload: { media_type: "color", color_hex: color, is_active: !!banner.isActive },
    };
  }

  const err = validStagedMedia(banner, restaurantId);
  if (err) return { ok: false, error: err };
  if (!(await fileExists(banner.objectKey!))) {
    return {
      ok: false,
      error: "The banner media is no longer available in storage. Upload it again.",
    };
  }
  return {
    ok: true,
    payload: {
      media_type: banner.mediaType,
      object_key: banner.objectKey,
      image_url: banner.mediaUrl,
      file_name: banner.fileName,
      file_size: banner.fileSize,
      mime_type: banner.mimeType,
      is_active: !!banner.isActive,
    },
  };
}

/**
 * Publishes the whole draft (hero media/color + ordered banner list)
 * atomically through the service-role-only `save_home_config` RPC. Every part
 * of the payload is re-validated server-side; the restaurant id comes from
 * the session, never from the client. Only after a successful commit are
 * orphaned R2 objects (dropped/replaced media and abandoned staged uploads)
 * removed.
 */
export async function saveHomeConfigAction(input: {
  hero: SaveHeroInput;
  banners: SaveBannerInput[];
}): Promise<{ ok: boolean; config?: HomeConfig; error?: string }> {
  try {
    await requirePageEdit("User App");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const hero = input?.hero;
  if (!hero || !MEDIA_TYPES.includes(hero.mediaType)) {
    return { ok: false, error: "Choose a hero media type." };
  }

  const hasMedia =
    hero.mediaType !== "color" ||
    input.banners.some((b) => b.mediaType !== "color");
  if (hasMedia && !r2Configured()) {
    const missingEnv = missingR2Env();
    return {
      ok: false,
      error: `Media storage is not configured (missing ${missingEnv.join(", ")}). Contact the platform team.`,
    };
  }

  // ── Hero validation ──
  const rpcHero: Record<string, unknown> = { type: hero.mediaType };
  if (hero.mediaType === "color") {
    const color = normalizeHexColor(hero.colorHex ?? "");
    if (!color) {
      return { ok: false, error: "Enter a valid hero HEX color (e.g. #FFF8F0)." };
    }
    rpcHero.color = color;
  } else {
    const err = validStagedMedia(hero, restaurantId);
    if (err) return { ok: false, error: err };
    if (!(await fileExists(hero.objectKey!))) {
      return {
        ok: false,
        error: "The hero media is no longer available in storage. Upload it again.",
      };
    }
    rpcHero.object_key = hero.objectKey;
    rpcHero.media_url = hero.mediaUrl;
    rpcHero.file_name = hero.fileName;
    rpcHero.file_size = hero.fileSize;
    rpcHero.mime_type = hero.mimeType;
  }

  // ── Tab strip colour (optional) ──
  const tabColor = normalizeHexColor(hero.tabColor ?? "");
  if (hero.tabColor && !tabColor) {
    return { ok: false, error: "Enter a valid tab strip HEX color (e.g. #2E0012)." };
  }
  if (tabColor) {
    rpcHero.tab_color = tabColor;
  }

  // ── Tab text/icon colour (optional) ──
  const tabsTextColor = normalizeHexColor(hero.tabsTextColor ?? "");
  if (hero.tabsTextColor && !tabsTextColor) {
    return {
      ok: false,
      error: "Enter a valid tabs text HEX color (e.g. #FFFFFF).",
    };
  }
  if (tabsTextColor) {
    rpcHero.tabs_text_color = tabsTextColor;
  }

  // ── Location icon colour (optional) ──
  const locationIconColor = normalizeHexColor(hero.locationIconColor ?? "");
  if (hero.locationIconColor && !locationIconColor) {
    return { ok: false, error: "Enter a valid location icon HEX color." };
  }
  if (locationIconColor) {
    rpcHero.location_icon_color = locationIconColor;
  }

  // ── Location text colour (optional) ──
  const locationTextColor = normalizeHexColor(hero.locationTextColor ?? "");
  if (hero.locationTextColor && !locationTextColor) {
    return { ok: false, error: "Enter a valid location text HEX color." };
  }
  if (locationTextColor) {
    rpcHero.location_text_color = locationTextColor;
  }

  // ── Banners validation ──
  if (!Array.isArray(input?.banners) || input.banners.length > MAX_BANNERS) {
    return { ok: false, error: `Maximum ${MAX_BANNERS} banners allowed.` };
  }

  const rpcBanners: Array<Record<string, unknown>> = [];
  for (const banner of input.banners) {
    if (!MEDIA_TYPES.includes(banner.mediaType)) {
      return { ok: false, error: "A banner has an invalid media type." };
    }
    if (banner.mediaType === "color") {
      const color = normalizeHexColor(banner.colorHex ?? "");
      if (!color) {
        return { ok: false, error: "A banner color must be a valid HEX color." };
      }
      rpcBanners.push({
        id: banner.id,
        media_type: "color",
        color_hex: color,
        is_active: !!banner.isActive,
      });
      continue;
    }
    if (banner.id) {
      rpcBanners.push({
        id: banner.id,
        media_type: banner.mediaType,
        is_active: !!banner.isActive,
      });
      continue;
    }
    const err = validStagedMedia(banner, restaurantId);
    if (err) return { ok: false, error: err };
    if (!(await fileExists(banner.objectKey!))) {
      return {
        ok: false,
        error: "A banner media is no longer available in storage. Upload it again.",
      };
    }
    rpcBanners.push({
      object_key: banner.objectKey,
      image_url: banner.mediaUrl,
      file_name: banner.fileName,
      file_size: banner.fileSize,
      mime_type: banner.mimeType,
      media_type: banner.mediaType,
      is_active: !!banner.isActive,
    });
  }

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc("save_home_config", {
    p_restaurant_id: restaurantId,
    p_hero: rpcHero,
    p_banners: rpcBanners,
  });

  if (error || !data) {
    console.error("[DB HOME CONFIG SAVE FAILED]", error);
    const message = error?.message ?? "";
    if (message.includes("does not belong to this restaurant")) {
      return {
        ok: false,
        error: "A saved banner no longer belongs to your restaurant. Refresh the page and try again.",
      };
    }
    return {
      ok: false,
      error: "Failed to save the configuration. Your changes are kept — please retry.",
    };
  }

  // SAFETY: only after the commit succeeded, garbage-collect R2 objects under
  // this restaurant's prefix that are no longer referenced by any saved row
  // (dropped banners, replaced media, abandoned staged uploads). This never
  // touches another restaurant's files and never runs on a failed save.
  if (r2Configured()) {
    await gcOrphanMediaObjects(restaurantId);
  }

  // ── Cart/account icon colour (optional, its own small RPC) ──
  let iconButtonsColor = "";
  if (hero.iconButtonsColor !== undefined) {
    const normalizedIcon = normalizeHexColor(hero.iconButtonsColor ?? "");
    if (hero.iconButtonsColor && !normalizedIcon) {
      return { ok: false, error: "Enter a valid icon button HEX color." };
    }
    const iconColor = normalizedIcon ?? "";
    const { error: iconErr } = await createServiceRoleClient().rpc(
      "save_home_icon_btn_color",
      {
        p_restaurant_id: restaurantId,
        p_color: iconColor,
      }
    );
    if (iconErr) {
      return { ok: false, error: "Failed to save the icon button color." };
    }
    const supabase = await createClient();
    const { data: heroRow } = await supabase
      .from(HERO_TABLE)
      .select("icon_buttons_color")
      .eq("restaurant_id", restaurantId)
      .maybeSingle();
    iconButtonsColor = normalizeHexColor(
      String((heroRow as { icon_buttons_color?: unknown } | null)?.icon_buttons_color ?? "")
    ) ?? "";
  }

  const saved = data as {
    hero?: Record<string, unknown>;
    banners?: HomeBanner[];
  };

  const savedHero = heroFromRow(saved.hero ?? {});
  if (iconButtonsColor) {
    savedHero.iconButtonsColor = iconButtonsColor;
  }

  const admin = createServiceRoleClient();
  const [tabsQuery, carouselQuery] = await Promise.all([
    admin
      .from("home_tabs")
      .select("id,name,emoji,display_order,color,city_ids")
      .eq("restaurant_id", restaurantId)
      .order("display_order", { ascending: true }),
    admin
      .from("home_tab_carousel_settings")
      .select("tab_id,auto_slide_enabled,slide_interval_seconds,infinite_loop,show_indicators")
      .eq("restaurant_id", restaurantId),
  ]);

  const savedBanners = (saved.banners ?? []) as HomeBanner[];
  const carouselSettings: CarouselSettingsEntry[] = (carouselQuery.data ?? []).map((row) => ({
    tabId: row.tab_id ? String(row.tab_id) : null,
    settings: normalizeCarouselSettings({
      autoSlideEnabled: row.auto_slide_enabled,
      slideIntervalSeconds: row.slide_interval_seconds,
      infiniteLoop: row.infinite_loop,
      showIndicators: row.show_indicators,
    }),
  }));

  return {
    ok: true,
    config: {
      hero: savedHero,
      banners: savedBanners,
      tabs: (tabsQuery.data ?? []) as HomeTabRow[],
      carouselSettings,
    },
  };
}

/**
 * Loads every per-tab override for the caller's own restaurant. Reads are
 * scoped by RLS to the restaurant resolved from the session.
 */
export async function getHomeTabConfigsAction(): Promise<{
  ok: boolean;
  configs?: HomeTabConfig[];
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
    .from(TAB_CONFIG_TABLE)
    .select("*")
    .eq("restaurant_id", restaurantId);

  return {
    ok: true,
    configs: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      tabId: String(row.tab_id ?? ""),
      hero: heroFromRow(row),
      banner: tabBannerFromRow(row),
    })),
  };
}

/**
 * Saves one tab's hero + banner override (service-role RPC, atomic). The tab
 * is always resolved server-side from the session — never from the browser —
 * and the RPC refuses a tab that does not belong to this restaurant.
 */
export async function saveHomeTabConfigAction(
  tabId: string,
  hero: SaveHeroInput,
  banner: SaveBannerInput | null
): Promise<{ ok: boolean; config?: HomeTabConfig; error?: string }> {
  try {
    await requirePageEdit("User App");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  if (!tabId) {
    return { ok: false, error: "Select a tab first." };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const heroResult = await buildRpcHeroPayload(hero, restaurantId);
  if (!heroResult.ok) return { ok: false, error: heroResult.error };
  const bannerResult = await buildRpcTabBannerPayload(banner, restaurantId);
  if (!bannerResult.ok) return { ok: false, error: bannerResult.error };

  const hasMedia =
    hero.mediaType !== "color" ||
    (banner !== null && banner.mediaType !== "color");
  if (hasMedia && !r2Configured()) {
    const missingEnv = missingR2Env();
    return {
      ok: false,
      error: `Media storage is not configured (missing ${missingEnv.join(", ")}). Contact the platform team.`,
    };
  }

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc("save_home_tab_config", {
    p_restaurant_id: restaurantId,
    p_tab_id: tabId,
    p_hero: heroResult.payload,
    p_banner: bannerResult.payload,
  });

  if (error || !data) {
    console.error("[DB HOME TAB CONFIG SAVE FAILED]", error);
    return {
      ok: false,
      error: "Failed to save this tab's configuration. Your changes are kept — please retry.",
    };
  }

  // SAFETY: only after the commit succeeded, garbage-collect R2 objects that
  // are no longer referenced (replaced tab media, dropped banners).
  if (r2Configured()) {
    await gcOrphanMediaObjects(restaurantId);
  }

  const saved = data as {
    hero?: Record<string, unknown>;
    banner?: Record<string, unknown> | null;
  };
  return {
    ok: true,
    config: {
      tabId,
      hero: heroFromRow(saved.hero),
      banner: tabBannerFromJson(saved.banner, tabId),
    },
  };
}

/**
 * Removes a tab's override so it falls back to the global hero/banners, and
 * garbage-collects the R2 objects it referenced.
 */
export async function resetHomeTabConfigAction(
  tabId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await requirePageEdit("User App");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  if (!tabId) {
    return { ok: false, error: "Select a tab first." };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const supabase = createServiceRoleClient();
  const { error } = await supabase.rpc("delete_home_tab_config", {
    p_tab_id: tabId,
  });

  if (error) {
    console.error("[DB HOME TAB CONFIG RESET FAILED]", error);
    return { ok: false, error: "Failed to reset this tab's configuration. Please retry." };
  }

  if (r2Configured()) {
    await gcOrphanMediaObjects(restaurantId);
  }

  return { ok: true };
}

/**
 * Saves carousel settings for one tab (or the global default when tabId is
 * null). Interval is validated against the allowed values.
 */
export async function saveCarouselSettingsAction(
  tabId: string | null,
  settingsInput: unknown
): Promise<{ ok: boolean; settings?: CarouselSettings; error?: string }> {
  try {
    await requirePageEdit("User App");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const settings = normalizeCarouselSettings(settingsInput);
  if (!CAROUSEL_INTERVALS.includes(settings.slideIntervalSeconds as (typeof CAROUSEL_INTERVALS)[number])) {
    return { ok: false, error: "Choose a valid slide interval (3, 5, 7, 10 or 15 seconds)." };
  }

  const supabase = createServiceRoleClient();

  if (tabId) {
    const { data: tab } = await supabase
      .from("home_tabs")
      .select("id")
      .eq("id", tabId)
      .eq("restaurant_id", restaurantId)
      .maybeSingle();
    if (!tab) {
      return { ok: false, error: "That tab is no longer in your menu." };
    }
  }

  const base = {
    restaurant_id: restaurantId,
    tab_id: tabId,
    auto_slide_enabled: settings.autoSlideEnabled,
    slide_interval_seconds: settings.slideIntervalSeconds,
    infinite_loop: settings.infiniteLoop,
    show_indicators: settings.showIndicators,
  };

  const query = tabId
    ? supabase.from("home_tab_carousel_settings").select("id").eq("restaurant_id", restaurantId).eq("tab_id", tabId)
    : supabase.from("home_tab_carousel_settings").select("id").eq("restaurant_id", restaurantId).is("tab_id", null);
  const { data: existing } = await query.maybeSingle();

  const result = existing
    ? await supabase.from("home_tab_carousel_settings").update(base).eq("id", (existing as { id: string }).id)
    : await supabase.from("home_tab_carousel_settings").insert(base);
  if (result.error) {
    console.error("[CAROUSEL SETTINGS] save failed", result.error);
    return { ok: false, error: "Could not save the carousel settings. Please try again." };
  }

  return { ok: true, settings };
}

async function gcOrphanMediaObjects(restaurantId: string): Promise<void> {
  const prefix = bannerKeyPrefixForRestaurant(restaurantId);
  let listed;
  try {
    listed = await listFiles(prefix, 500);
  } catch (e) {
    console.error("[R2 HOME MEDIA GC LIST FAILED]", prefix, e);
    return;
  }

  const keys = (listed.Contents ?? [])
    .map((entry) => entry.Key)
    .filter((key): key is string => Boolean(key));
  if (keys.length === 0) return;

  const supabase = await createClient();
  const [{ data: banners }, { data: hero }, { data: tabConfigs }] =
    await Promise.all([
      supabase.from(TABLE).select("object_key").eq("restaurant_id", restaurantId),
      supabase.from(HERO_TABLE).select("object_key").eq("restaurant_id", restaurantId),
      supabase
        .from(TAB_CONFIG_TABLE)
        .select("object_key, banner_object_key")
        .eq("restaurant_id", restaurantId),
    ]);

  const referenced = new Set<string>(
    [
      ...(banners ?? []).map((row) => row.object_key as string),
      ...(hero ?? []).map((row) => row.object_key as string),
      ...(
        (tabConfigs ?? []) as Array<{
          object_key: string | null;
          banner_object_key: string | null;
        }>
      ).flatMap((row) => [row.object_key, row.banner_object_key]),
    ].filter((key): key is string => Boolean(key))
  );

  for (const key of keys) {
    if (referenced.has(key)) continue;
    try {
      await deleteFile(key);
      console.log(`[R2 HOME MEDIA GC] deleted orphan: ${key}`);
    } catch (e) {
      console.error("[R2 HOME MEDIA GC DELETE FAILED]", key, e);
    }
  }
}
