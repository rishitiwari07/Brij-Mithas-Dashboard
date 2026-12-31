/**
 * Home screen tab bar visibility.
 *
 * The tab names and icons already live in `public.home_tabs`. The single
 * ON/OFF switch is stored in the existing per-tenant `app_settings` table under
 * this key, so no new table or migration is needed:
 *
 *   { "enabled": true }
 *
 * Default is ON: a restaurant that has never touched the switch keeps the bar
 * exactly as it is today.
 */
export const HOME_TABS_ENABLED_SETTINGS_KEY = "home_tabs_enabled";

export interface HomeTabsVisibility {
  enabled: boolean;
}

export function defaultHomeTabsVisibility(): HomeTabsVisibility {
  return { enabled: true };
}

/**
 * Tolerant reader for the stored jsonb value. Older/hand-written rows may hold
 * a bare boolean or a JSON string instead of the object shape.
 */
export function normalizeHomeTabsVisibility(raw: unknown): HomeTabsVisibility {
  let value = raw;

  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return defaultHomeTabsVisibility();
    }
  }

  if (typeof value === "boolean") return { enabled: value };
  if (value && typeof value === "object") {
    const enabled = (value as Record<string, unknown>).enabled;
    if (typeof enabled === "boolean") return { enabled };
  }

  return defaultHomeTabsVisibility();
}

export function homeTabsVisibilityPayload(enabled: boolean): HomeTabsVisibility {
  return { enabled };
}

/* -------------------------------------------------------------------------- */
/* Draft + "Save changes"                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Editing model behind the page's single **Save changes** button.
 *
 * Nothing on the tabs page touches the database while the owner is editing:
 * adding, renaming, re-iconing, deleting and dragging all mutate a local
 * draft, and one save reconciles the draft against the saved rows. That keeps
 * a half-finished edit (say, three tabs renamed but not yet saved) from
 * reaching the customer app, and makes the whole page a single transaction-like
 * apply instead of one request per click.
 */
export const HOME_TAB_NAME_MAX_LENGTH = 40;

/** Shipped fallback icon, matching the customer app. */
export const DEFAULT_TAB_EMOJI = "🍴";

/** A tab row as it exists in `public.home_tabs`. */
export interface HomeTabRow {
  id: string;
  name: string;
  emoji: string;
  city_ids?: string[] | null;
  /** Per-tab fill color (#RRGGBB), or null for the built-in palette. */
  color?: string | null;
  /** Hidden tabs stay saved but do not appear in the customer app. */
  is_visible?: boolean | null;
}

/** A tab as the owner is editing it. `id` is null until the first save. */
export interface HomeTabDraft {
  /** Stable React/dnd key; equals `id` for rows that already exist. */
  clientId: string;
  id: string | null;
  name: string;
  emoji: string;
  cityIds: string[] | null;
  /** Per-tab fill color, or null for the built-in maroon palette. */
  color: string | null;
  /** Hidden tabs skip the customer app; default visible. */
  visible: boolean;
}

let draftSequence = 0;

export function newTabDraft(
  name: string,
  emoji: string = DEFAULT_TAB_EMOJI,
  cityIds: string[] | null = null,
  clientId?: string,
  color: string | null = null,
  visible: boolean = true
): HomeTabDraft {
  draftSequence += 1;
  return {
    clientId: clientId ?? `draft-${Date.now().toString(36)}-${draftSequence}`,
    id: null,
    name: name.trim(),
    emoji: emoji.trim() || DEFAULT_TAB_EMOJI,
    cityIds: cityIds && cityIds.length > 0 ? [...cityIds] : null,
    color,
    visible,
  };
}

export function draftFromRows(rows: HomeTabRow[]): HomeTabDraft[] {
  return rows.map((row) => ({
    clientId: row.id,
    id: row.id,
    name: row.name,
    emoji: row.emoji || DEFAULT_TAB_EMOJI,
    cityIds:
      row.city_ids && row.city_ids.length > 0 ? [...row.city_ids] : null,
    color: row.color && row.color.trim() ? row.color.trim() : null,
    visible: row.is_visible !== false,
  }));
}

function sameCitySet(a: string[] | null, b: string[] | null): boolean {
  const left = [...(a ?? [])].sort();
  const right = [...(b ?? [])].sort();
  if (left.length !== right.length) return false;
  return left.every((value, index) => value === right[index]);
}

/**
 * True when the draft differs from what is saved. Order counts, because the
 * customer app renders the bar in `display_order`.
 */
export function homeTabsDirty(
  saved: HomeTabDraft[],
  draft: HomeTabDraft[]
): boolean {
  if (saved.length !== draft.length) return true;
  return draft.some((row, index) => {
    const before = saved[index];
    return (
      before.id !== row.id ||
      before.name !== row.name ||
      before.emoji !== row.emoji ||
      (before.color ?? "") !== (row.color ?? "") ||
      before.visible !== row.visible ||
      !sameCitySet(before.cityIds, row.cityIds)
    );
  });
}

export interface HomeTabChangePlan {
  /** Saved rows the draft dropped. */
  deleteIds: string[];
  /** Saved rows whose name, icon, color, cities, visibility or position changed. */
  updates: Array<{
    id: string;
    name: string;
    emoji: string;
    color: string | null;
    cityIds: string[] | null;
    visible: boolean;
    displayOrder: number;
  }>;
  /** Draft rows that do not exist yet. */
  inserts: Array<{
    name: string;
    emoji: string;
    color: string | null;
    cityIds: string[] | null;
    visible: boolean;
    displayOrder: number;
  }>;
}

/**
 * Diffs the saved rows against the draft. Every surviving row is written with
 * its draft position, so one save both renames and reorders — the customer app
 * never observes an in-between order.
 */
export function planHomeTabChanges(
  existingIds: string[],
  draft: HomeTabDraft[]
): HomeTabChangePlan {
  const existing = new Set(existingIds);
  const kept = new Set<string>();
  const updates: HomeTabChangePlan["updates"] = [];
  const inserts: HomeTabChangePlan["inserts"] = [];

  draft.forEach((row, displayOrder) => {
    const record = {
      name: row.name,
      emoji: row.emoji,
      color: row.color,
      cityIds: row.cityIds,
      visible: row.visible,
      displayOrder,
    };
    if (row.id && existing.has(row.id) && !kept.has(row.id)) {
      kept.add(row.id);
      updates.push({ id: row.id, ...record });
    } else {
      inserts.push(record);
    }
  });

  return {
    deleteIds: existingIds.filter((id) => !kept.has(id)),
    updates,
    inserts,
  };
}

/**
 * Normalizes a per-tab color: null/'' → null; `#abc` → `#AABBCC`;
 * invalid values → an error object.
 */
function normalizeTabColor(raw: unknown): string | null | { error: string } {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") {
    return { error: "Tab color must be a hex colour." };
  }
  const value = raw.trim();
  if (!value) return null;
  let hex = value.startsWith("#") ? value.slice(1) : value;
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) {
    return { error: "Tab color must be a valid hex colour (e.g. #FF5500)." };
  }
  return `#${hex.toUpperCase()}`;
}

/**
 * Server-side reader for the draft payload. Rejects anything the page could
 * not have produced, so a tampered request cannot write blank names or an
 * unbounded number of rows.
 */
export function normalizeTabDraftInput(
  raw: unknown
): { ok: true; rows: HomeTabDraft[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) {
    return { ok: false, error: "The tab list is missing." };
  }
  if (raw.length > 24) {
    return { ok: false, error: "A home screen supports up to 24 tabs." };
  }

  const rows: HomeTabDraft[] = [];
  const seenIds = new Set<string>();

  for (let index = 0; index < raw.length; index += 1) {
    const entry = raw[index];
    if (!entry || typeof entry !== "object") {
      return { ok: false, error: `Tab ${index + 1} is invalid.` };
    }
    const record = entry as Record<string, unknown>;

    const name = typeof record.name === "string" ? record.name.trim() : "";
    if (!name) {
      return { ok: false, error: `Tab ${index + 1} needs a name.` };
    }
    if (name.length > HOME_TAB_NAME_MAX_LENGTH) {
      return {
        ok: false,
        error: `Tab names must be ${HOME_TAB_NAME_MAX_LENGTH} characters or fewer.`,
      };
    }

    const rawEmoji = typeof record.emoji === "string" ? record.emoji.trim() : "";
    const rawId =
      typeof record.id === "string" && record.id.trim()
        ? record.id.trim()
        : null;
    if (rawId && seenIds.has(rawId)) {
      return { ok: false, error: `"${name}" appears twice in the list.` };
    }
    if (rawId) seenIds.add(rawId);

    const cityIds = Array.isArray(record.cityIds)
      ? Array.from(
          new Set(
            record.cityIds
              .filter(
                (value): value is string =>
                  typeof value === "string" && value.trim().length > 0
              )
              .map((value) => value.trim())
          )
        )
      : null;

    const normalizedColor = normalizeTabColor(record.color);
    if (normalizedColor && typeof normalizedColor === "object") {
      return {
        ok: false,
        error: `Tab ${index + 1}: ${normalizedColor.error}`,
      };
    }

    rows.push({
      clientId: rawId ?? `draft-${index}`,
      id: rawId,
      name,
      emoji: rawEmoji || DEFAULT_TAB_EMOJI,
      cityIds: cityIds && cityIds.length > 0 ? cityIds : null,
      color: normalizedColor,
      visible: typeof record.visible === "boolean" ? record.visible : true,
    });
  }

  return { ok: true, rows };
}
