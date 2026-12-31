/**
 * Section 5 — full-width promotional banners in the customer app, rendered
 * below the four-card strip. The dashboard manages a list of images (R2);
 * the customer app shows them as an edge-to-edge carousel with dots and
 * optional auto-scroll (same behaviour as Section 3).
 *
 * Storage shape (key `user_app_section_5_banner`):
 *   version 2: { version: 2, banners: [...], autoSlideEnabled, slideIntervalSeconds }
 *   version 1 (legacy, still read): { version: 1, imageUrl, objectKey,
 *                                     assignAllTabs?, tabIds? }
 * Legacy values are normalized into a single-item v2 list on read/save.
 */

export const SECTION5_BANNER_SETTINGS_KEY = "user_app_section_5_banner";

export const SECTION5_INTERVAL_OPTIONS = [3, 4, 5, 7, 10, 15] as const;

/** One banner in the Section 5 carousel. */
export interface Section5BannerItem {
  /** Stable client id (React key / edit targeting); not stored for logic. */
  id: string;
  imageUrl: string;
  objectKey: string | null;
  /** True when the banner shows on every tab (legacy default). */
  assignAllTabs: boolean;
  /** Specific tab ids the banner is assigned to (ignored when all-tabs). */
  tabIds: string[];
}

export interface Section5BannerConfig {
  version: 2;
  banners: Section5BannerItem[];
  /** Auto-advance the carousel in the customer app. */
  autoSlideEnabled: boolean;
  /** Seconds each banner stays on screen (one of SECTION5_INTERVAL_OPTIONS). */
  slideIntervalSeconds: number;
}

/** One home-screen tab, for the banner assignment editor. */
export interface Section5TabRef {
  id: string;
  name: string;
}

function parseTabIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
    .map((t) => t.trim());
}

function parseInterval(raw: unknown): number {
  const value =
    typeof raw === "number" ? raw : Number(raw ?? 0);
  return SECTION5_INTERVAL_OPTIONS.includes(
    value as (typeof SECTION5_INTERVAL_OPTIONS)[number]
  )
    ? value
    : 4;
}

function normalizeItem(raw: unknown, index: number): Section5BannerItem | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const imageUrl = typeof obj.imageUrl === "string" ? obj.imageUrl.trim() : "";
  if (!imageUrl) return null;
  const objectKey =
    typeof obj.objectKey === "string" && obj.objectKey.trim()
      ? obj.objectKey.trim()
      : null;
  const assignAllTabs = obj.assignAllTabs !== false;
  const tabIds = parseTabIds(obj.tabIds);
  const id =
    typeof obj.id === "string" && obj.id.trim()
      ? obj.id.trim()
      : `section5-banner-${index}`;
  return {
    id,
    imageUrl,
    objectKey,
    assignAllTabs,
    tabIds: assignAllTabs ? [] : tabIds,
  };
}

export function emptySection5BannerConfig(): Section5BannerConfig {
  return {
    version: 2,
    banners: [],
    autoSlideEnabled: true,
    slideIntervalSeconds: 4,
  };
}

export function normalizeSection5BannerConfig(
  raw: unknown
): Section5BannerConfig {
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;

    // v2: a list of banners + carousel settings.
    if (Array.isArray(obj.banners)) {
      const banners = obj.banners
        .map((item, i) => normalizeItem(item, i))
        .filter((item): item is Section5BannerItem => item !== null);
      return {
        version: 2,
        banners,
        autoSlideEnabled: obj.autoSlideEnabled !== false,
        slideIntervalSeconds: parseInterval(obj.slideIntervalSeconds),
      };
    }

    // v1 legacy: a single image (optionally tab-scoped by the earlier
    // single-banner iteration) → one-item list.
    const imageUrl =
      typeof obj.imageUrl === "string" ? obj.imageUrl.trim() : "";
    if (imageUrl) {
      const item = normalizeItem(
        {
          id: "legacy",
          imageUrl,
          objectKey: obj.objectKey,
          assignAllTabs: obj.assignAllTabs,
          tabIds: obj.tabIds,
        },
        0
      );
      return {
        version: 2,
        banners: item ? [item] : [],
        autoSlideEnabled: obj.autoSlideEnabled !== false,
        slideIntervalSeconds: parseInterval(obj.slideIntervalSeconds),
      };
    }
  }
  return emptySection5BannerConfig();
}
