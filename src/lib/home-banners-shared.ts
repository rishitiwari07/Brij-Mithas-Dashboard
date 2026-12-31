/**
 * Shared validation/constants for the Restaurant Dashboard Home Screen
 * Banner Management (`/apps/user/home-banners`).
 *
 * This module is deliberately pure (no server/client I/O) so the same rules
 * are used by the server actions, the client page, and unit tests.
 */

export const R2_PREFIX = "home-banners";

export const MAX_BANNERS = 10;

export const MIN_BANNER_WIDTH = 640;
export const MIN_BANNER_HEIGHT = 240;

export const DEFAULT_HERO_COLOR = "#FFF8F0";

/** Media kinds supported for the hero and every promotional banner. */
export type MediaType = "color" | "image" | "gif";

export const MEDIA_TYPES: MediaType[] = ["color", "image", "gif"];

/** File sizes per media kind (server-enforced; mirrors the RPC). */
export const MAX_MEDIA_BYTES: Record<Exclude<MediaType, "color">, number> = {
  image: 3 * 1024 * 1024, // 3 MB
  gif: 8 * 1024 * 1024, // 8 MB
};

export const ALLOWED_MIME_TYPES: Record<string, { type: MediaType; ext: string }> = {
  "image/jpeg": { type: "image", ext: "jpg" },
  "image/jpg": { type: "image", ext: "jpg" },
  "image/png": { type: "image", ext: "png" },
  "image/webp": { type: "image", ext: "webp" },
  "image/avif": { type: "image", ext: "avif" },
  "image/gif": { type: "gif", ext: "gif" },
};

export const HERO_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

/** Human-readable label for the media selector. */
export const MEDIA_LABELS: Record<MediaType, string> = {
  color: "Color",
  image: "Image",
  gif: "GIF",
};

/** One saved banner row as stored in `home_banners`. */
export interface HomeBanner {
  id: string;
  image_url: string;
  object_key: string;
  file_name: string;
  file_size: number;
  mime_type: string;
  display_order: number;
  is_active: boolean;
  media_type: MediaType;
  color_hex: string | null;
  created_at: string;
  updated_at: string;
}

/** A staged media upload descriptor returned by the upload server action. */
export interface StagedMedia {
  mediaType: MediaType;
  objectKey: string;
  mediaUrl: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
}

/** Saved hero configuration as stored in `home_hero_settings`. */
export interface HeroConfig {
  mediaType: MediaType;
  colorHex: string;
  /** Colour of the header area above the customer app's tabs. */
  tabColor: string;
  /** Colour of the customer app's tab names + icons. */
  tabsTextColor: string;
  /** Colour of the customer app's location icon. */
  locationIconColor: string;
  /** Colour of the customer app's location text. */
  locationTextColor: string;
  /** Colour of the customer app's glass cart/account icons. */
  iconButtonsColor: string;
  mediaUrl: string;
  objectKey: string | null;
  fileName: string;
  fileSize: number;
  mimeType: string;
}

/** Media input for the save action (saved row or newly staged upload). */
export interface SaveMediaInput {
  mediaType: MediaType;
  colorHex?: string;
  objectKey?: string;
  mediaUrl?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
}

/** Hero input for the save action (same media shape). */
export interface SaveHeroInput extends SaveMediaInput {
  tabColor?: string;
  tabsTextColor?: string;
  locationIconColor?: string;
  locationTextColor?: string;
  iconButtonsColor?: string;
}

/** Banner input for the save action (order = array order). */
export interface SaveBannerInput extends SaveMediaInput {
  id?: string;
  isActive: boolean;
}

/** Carousel behaviour for one tab (or the global default when tabId is null). */
export interface CarouselSettings {
  autoSlideEnabled: boolean;
  /** One of the allowed interval values (seconds). */
  slideIntervalSeconds: number;
  infiniteLoop: boolean;
  showIndicators: boolean;
}

export const CAROUSEL_INTERVALS = [3, 5, 7, 10, 15] as const;
export type CarouselInterval = (typeof CAROUSEL_INTERVALS)[number];

export function defaultCarouselSettings(): CarouselSettings {
  return {
    autoSlideEnabled: true,
    slideIntervalSeconds: 5,
    infiniteLoop: true,
    showIndicators: true,
  };
}

/** Tolerant reader for stored carousel settings (unknown values fall back). */
export function normalizeCarouselSettings(value: unknown): CarouselSettings {
  const base = defaultCarouselSettings();
  if (!value || typeof value !== "object") return base;
  const obj = value as Record<string, unknown>;
  const interval =
    typeof obj.slideIntervalSeconds === "number"
      ? obj.slideIntervalSeconds
      : Number(obj.slideIntervalSeconds ?? 0);
  return {
    autoSlideEnabled: obj.autoSlideEnabled !== false,
    slideIntervalSeconds: CAROUSEL_INTERVALS.includes(interval as CarouselInterval)
      ? interval
      : base.slideIntervalSeconds,
    infiniteLoop: obj.infiniteLoop !== false,
    showIndicators: obj.showIndicators !== false,
  };
}

/** Normalize "#abc" / "#aabbcc" to uppercase "#AABBCC". */
export function normalizeHexColor(input: string): string | null {
  const trimmed = (input ?? "").trim();
  if (!HERO_COLOR_RE.test(trimmed)) {
    if (/^#[0-9A-Fa-f]{3}$/.test(trimmed)) {
      const [r, g, b] = trimmed.slice(1);
      return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
    }
    return null;
  }
  return trimmed.toUpperCase();
}

/** The R2 object-key prefix that belongs to one restaurant. */
export function bannerKeyPrefixForRestaurant(restaurantId: string): string {
  return `${R2_PREFIX}/${restaurantId}/`;
}

/** True when `key` is a staged/saved object key owned by this restaurant. */
export function isBannerKeyInRestaurant(
  key: string,
  restaurantId: string
): boolean {
  if (!key || key.startsWith("http")) return false;
  return key.startsWith(bannerKeyPrefixForRestaurant(restaurantId));
}

/** Media kind for a file MIME type, or null when unsupported. */
export function mediaTypeFromMime(mime: string): MediaType | null {
  return ALLOWED_MIME_TYPES[mime?.toLowerCase()]?.type ?? null;
}

/** Does the file's MIME type match the declared media kind? */
export function mediaMimeMatches(type: MediaType, mime: string): boolean {
  if (type === "color") return false;
  return mediaTypeFromMime(mime) === type;
}

/** Returns an error message when the selected file fails basic checks. */
export function validateMediaFile(file: { type: string; size: number }): string | null {
  if (!file || file.size <= 0) return "No media file was selected.";
  const allowed = ALLOWED_MIME_TYPES[file.type?.toLowerCase()];
  if (!allowed) {
    return "Supported formats: JPG, PNG, WebP, AVIF and GIF.";
  }
  const max = MAX_MEDIA_BYTES[allowed.type as Exclude<MediaType, "color">];
  if (file.size > max) {
    const mb = Math.round(max / 1024 / 1024);
    return `Files of this type must be ${mb} MB or smaller.`;
  }
  return null;
}

/** Validates a full save payload client-side (mirrors the server rules). */
export function validateSaveDraft(input: {
  hero: SaveHeroInput;
  banners: SaveBannerInput[];
}): string | null {
  const hero = input?.hero;
  if (!hero || !MEDIA_TYPES.includes(hero.mediaType)) {
    return "Choose a hero media type.";
  }
  if (hero.mediaType === "color") {
    if (!normalizeHexColor(hero.colorHex ?? "")) {
      return "Enter a valid hero HEX color (e.g. #FFF8F0).";
    }
  } else if (
    !hero.objectKey ||
    !hero.mediaUrl ||
    !hero.fileName ||
    validateMediaFile({
      type: hero.mimeType ?? "",
      size: hero.fileSize ?? 0,
    }) ||
    !mediaMimeMatches(hero.mediaType, hero.mimeType ?? "")
  ) {
    return "Hero media is missing or mismatched upload details.";
  }

  if (!Array.isArray(input?.banners) || input.banners.length > MAX_BANNERS) {
    return `Maximum ${MAX_BANNERS} banners allowed.`;
  }
  for (const banner of input.banners) {
    if (!MEDIA_TYPES.includes(banner.mediaType)) {
      return "A banner has an invalid media type.";
    }
    if (banner.mediaType === "color") {
      if (!normalizeHexColor(banner.colorHex ?? "")) {
        return "A banner color must be a valid HEX color.";
      }
      continue;
    }
    const err = validateMediaFile({
      type: banner.mimeType ?? "",
      size: banner.fileSize ?? 0,
    });
    if (err) return err;
    if (!mediaMimeMatches(banner.mediaType, banner.mimeType ?? "")) {
      return "A banner media type does not match the uploaded file.";
    }
    if (!banner.id && (!banner.objectKey || !banner.fileName || !banner.mediaUrl)) {
      return "A newly added banner is missing upload details.";
    }
  }
  return null;
}
