/**
 * Section 7 — end-of-feed banners.
 *
 * A banner is either assigned to ALL tabs or to one or more specific tabs, and
 * renders only at the very end of the matching tabs' feeds, after every other
 * section. There is no legacy single-image shape: a banner without an image,
 * and without at least one tab unless it is all-tabs, is dropped.
 */

export const SECTION7_BANNER_SETTINGS_KEY = "user_app_section_7_banners";

/** One Section 7 banner. */
export interface Section7BannerItem {
  /** Stable client id (React key / edit targeting); not stored for logic. */
  id: string;
  imageUrl: string;
  objectKey: string | null;
  /** Assigned tabs (multi-select); [] when [assignAllTabs] is true. */
  tabIds: string[];
  /** True = show at the end of every tab's feed. */
  assignAllTabs: boolean;
}

export interface Section7BannerConfig {
  version: 1;
  banners: Section7BannerItem[];
}

export function emptySection7BannerConfig(): Section7BannerConfig {
  return { version: 1, banners: [] };
}

function parseTabIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const id = entry.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function normalizeItem(raw: unknown, index: number): Section7BannerItem | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const imageUrl = typeof obj.imageUrl === "string" ? obj.imageUrl.trim() : "";
  if (!imageUrl) return null;
  const assignAllTabs = obj.assignAllTabs === true;

  // v1 stored one `tabId`; newer rows store `tabIds`. Read both so an existing
  // banner keeps its assignment.
  let tabIds = parseTabIds(obj.tabIds);
  if (tabIds.length === 0 && typeof obj.tabId === "string" && obj.tabId.trim()) {
    tabIds = [obj.tabId.trim()];
  }
  if (!assignAllTabs && tabIds.length === 0) return null;

  const objectKey =
    typeof obj.objectKey === "string" && obj.objectKey.trim()
      ? obj.objectKey.trim()
      : null;
  const id =
    typeof obj.id === "string" && obj.id.trim() ? obj.id.trim() : `s7-${index}`;
  return {
    id,
    imageUrl,
    objectKey,
    tabIds: assignAllTabs ? [] : tabIds,
    assignAllTabs,
  };
}

/** Tolerant reader: only valid banners (all-tabs or tab-assigned) survive. */
export function normalizeSection7BannerConfig(
  raw: unknown
): Section7BannerConfig {
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.banners)) {
      const banners = obj.banners
        .map((item, i) => normalizeItem(item, i))
        .filter((item): item is Section7BannerItem => item !== null);
      return { version: 1, banners };
    }
  }
  return emptySection7BannerConfig();
}

/**
 * Assignment rule for TAB-SPECIFIC banners: every banner needs at least one
 * tab, and a tab can belong to only one banner. All-tabs banners are
 * independent of that budget. Returns a user-facing error, or null when the
 * config is valid. Used by the dashboard page and the save action.
 */
export function section7AssignmentError(
  config: Section7BannerConfig,
  tabCount: number
): string | null {
  const tabSpecific = config.banners.filter((banner) => !banner.assignAllTabs);
  if (tabSpecific.length > tabCount) {
    return `You can add at most ${tabCount} banner${
      tabCount === 1 ? "" : "s"
    } assigned to specific tabs. All-tabs banners don't count.`;
  }
  const seen = new Set<string>();
  for (const banner of tabSpecific) {
    if (banner.tabIds.length === 0) {
      return "Every banner needs at least one tab, or choose All tabs.";
    }
    for (const tabId of banner.tabIds) {
      if (seen.has(tabId)) {
        return "Each tab can be used by only one banner. That tab is already assigned.";
      }
      seen.add(tabId);
    }
  }
  return null;
}
