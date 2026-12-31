"use server";

import { requirePageEdit, requirePageLevel } from "@/lib/require-access";
import {
  buildFilterChipRows,
  FILTER_CHIP_DEFAULTS,
  isValidFilterChipOrder,
  type FilterChipOverride,
  type FilterChipRow,
} from "@/lib/offer-cards-rows";
import { createClient } from "@/lib/supabase/server";

const TABLE = "filter_chip_names" as const;

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" && data ? data : null;
}

function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

/** Row state a mutation is allowed to change. Omitted fields stay as saved. */
interface ChipPatch {
  displayName?: string;
  isActive?: boolean;
  isRemoved?: boolean;
}

/**
 * Upserts one chip row.
 *
 * Every mutation goes through here so a rename never resets the hide/remove
 * flags and hiding never re-adds a deleted card — the row is always written
 * with its full state instead of only the column being changed.
 */
async function writeChip(
  restaurantId: string,
  key: string,
  patch: ChipPatch
): Promise<{ ok: boolean; error?: string }> {
  const chip = FILTER_CHIP_DEFAULTS.find((c) => c.key === key);
  if (!chip) {
    return { ok: false, error: "Unknown chip key." };
  }

  const supabase = await createClient();
  const { data: existing, error: readError } = await supabase
    .from(TABLE)
    .select("display_name, is_active, is_removed")
    .eq("restaurant_id", restaurantId)
    .eq("chip_key", key)
    .maybeSingle();

  if (readError) {
    return { ok: false, error: errorMessage(readError, "Could not load the chip.") };
  }

  const { error } = await supabase.from(TABLE).upsert(
    {
      restaurant_id: restaurantId,
      chip_key: key,
      display_name:
        patch.displayName ?? (existing?.display_name as string | undefined) ?? chip.label,
      is_active: patch.isActive ?? (existing?.is_active as boolean | undefined) ?? true,
      is_removed: patch.isRemoved ?? (existing?.is_removed as boolean | undefined) ?? false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "restaurant_id,chip_key" }
  );

  if (error) {
    return { ok: false, error: errorMessage(error, "Could not update the chip.") };
  }
  return { ok: true };
}

export async function listOfferCardsAction(): Promise<{
  ok: boolean;
  chips?: FilterChipRow[];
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
    .select("chip_key, display_name, is_active, is_removed, display_order")
    .eq("restaurant_id", restaurantId);

  if (error) {
    return { ok: false, error: errorMessage(error, "Could not load offer cards.") };
  }

  const overrides = new Map<string, FilterChipOverride>();
  for (const row of data ?? []) {
    if (typeof row.chip_key === "string" && typeof row.display_name === "string") {
      overrides.set(row.chip_key, {
        name: row.display_name,
        isActive: row.is_active !== false,
        isRemoved: row.is_removed === true,
        displayOrder: typeof row.display_order === "number" ? row.display_order : null,
      });
    }
  }

  // Rows for keys the catalog no longer knows are ignored by the merge, so a
  // stale saved card can never appear in the dashboard list.
  return { ok: true, chips: buildFilterChipRows(overrides) };
}

export async function toggleOfferCardActiveAction(
  key: string,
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

  // Hide = still in the restaurant's list, just not shown in the app.
  return writeChip(restaurantId, key, { isActive: active, isRemoved: false });
}

export async function renameOfferCardAction(
  key: string,
  name: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await requirePageEdit("User App");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  const trimmed = name.trim();
  if (!trimmed) {
    return { ok: false, error: "Chip name is required." };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  // Resetting to the default name keeps the saved row (with its hide/remove
  // flags) instead of deleting it, so the chip never silently reappears.
  return writeChip(restaurantId, key, { displayName: trimmed });
}

/** Puts a deleted (or never added) card back into the restaurant's list. */
export async function addOfferCardAction(key: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await requirePageEdit("User App");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  // Added back = listed and visible in the app (the card's saved name and
  // color/icon are unchanged — visuals are fixed in the app).
  return writeChip(restaurantId, key, { isRemoved: false, isActive: true });
}

/**
 * Removes a card from the restaurant's list. The row (and any custom name) is
 * kept, so the card can be added back from the Add list; the app hides it.
 */
export async function deleteOfferCardAction(
  key: string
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

  return writeChip(restaurantId, key, { isRemoved: true, isActive: false });
}

/**
 * Saves the restaurant's own card sequence (drag-to-reorder).
 *
 * Only listed cards get a new position — a deleted card keeps its slot, so
 * adding it back restores it where it was. The payload is validated against the
 * catalog, and any listed card missing from it is kept at the end instead of
 * being silently dropped.
 */
export async function reorderOfferCardsAction(
  keys: unknown
): Promise<{ ok: boolean; error?: string }> {
  try {
    await requirePageEdit("User App");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  if (!isValidFilterChipOrder(keys)) {
    return { ok: false, error: "That card order is not valid. Reload the page and try again." };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from(TABLE)
    .select("chip_key, display_name, is_active, is_removed, display_order")
    .eq("restaurant_id", restaurantId);

  if (error) {
    return { ok: false, error: errorMessage(error, "Could not load offer cards.") };
  }

  const saved = new Map<
    string,
    { displayName: string; isActive: boolean; isRemoved: boolean; position: number | null }
  >();
  for (const row of data ?? []) {
    if (typeof row.chip_key === "string") {
      saved.set(row.chip_key, {
        displayName: typeof row.display_name === "string" ? row.display_name : "",
        isActive: row.is_active !== false,
        isRemoved: row.is_removed === true,
        position: typeof row.display_order === "number" ? row.display_order : null,
      });
    }
  }

  const catalogIndex = new Map(FILTER_CHIP_DEFAULTS.map((chip, index) => [chip.key, index]));
  const isListed = (key: string) => saved.get(key)?.isRemoved !== true;

  // Everything currently in the restaurant's list, in its saved sequence.
  const listed = FILTER_CHIP_DEFAULTS.map((chip) => chip.key)
    .filter(isListed)
    .sort((a, b) => {
      const pa = saved.get(a)?.position ?? Number.MAX_SAFE_INTEGER;
      const pb = saved.get(b)?.position ?? Number.MAX_SAFE_INTEGER;
      if (pa !== pb) return pa - pb;
      return (catalogIndex.get(a) ?? 0) - (catalogIndex.get(b) ?? 0);
    });

  const requested = keys.filter(isListed);
  const finalKeys = [...requested, ...listed.filter((key) => !requested.includes(key))];
  if (finalKeys.length === 0) {
    // Nothing is in the restaurant's list (everything was deleted elsewhere) —
    // there is no sequence to store.
    return { ok: true };
  }

  const now = new Date().toISOString();
  const payload = finalKeys.map((key, index) => {
    const chip = FILTER_CHIP_DEFAULTS.find((c) => c.key === key);
    const existing = saved.get(key);
    return {
      restaurant_id: restaurantId,
      chip_key: key,
      display_name: existing?.displayName || chip?.label || key,
      is_active: existing ? existing.isActive : true,
      is_removed: false,
      display_order: index,
      updated_at: now,
    };
  });

  const { error: writeError } = await supabase
    .from(TABLE)
    .upsert(payload, { onConflict: "restaurant_id,chip_key" });

  if (writeError) {
    return { ok: false, error: errorMessage(writeError, "Could not save the card order.") };
  }
  return { ok: true };
}

const SLIDE_SETTINGS_KEY = "home_offer_cards_slide";
const SLIDE_DEFAULT_INTERVAL_SECONDS = 4;

export interface OfferCardSlide {
  enabled: boolean;
  intervalSeconds: number;
}

function normalizeSlide(value: unknown): OfferCardSlide {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const enabled = raw.enabled === true;
  const n =
    typeof raw.intervalSeconds === "number"
      ? raw.intervalSeconds
      : Number(raw.intervalSeconds ?? 0);
  const intervalSeconds = Number.isFinite(n)
    ? Math.min(60, Math.max(1, Math.trunc(n)))
    : SLIDE_DEFAULT_INTERVAL_SECONDS;
  return { enabled, intervalSeconds };
}

/**
 * The saved auto-slide setting for the customer app's sliding cards. A missing
 * row means "off" (the app keeps its shipped 4s interval).
 */
export async function getOfferCardsSlideAction(): Promise<{
  ok: boolean;
  slide?: OfferCardSlide;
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

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("app_settings")
      .select("value")
      .eq("restaurant_id", restaurantId)
      .eq("key", SLIDE_SETTINGS_KEY)
      .maybeSingle();
    if (error) {
      return { ok: false, error: errorMessage(error, "Could not load the slide setting.") };
    }
    return { ok: true, slide: normalizeSlide((data as { value?: unknown } | null)?.value) };
  } catch {
    return { ok: false, error: "Could not load the slide setting." };
  }
}

/** Saves the auto-slide toggle + seconds. */
export async function saveOfferCardsSlideAction(
  slide: unknown
): Promise<{ ok: boolean; slide?: OfferCardSlide; error?: string }> {
  try {
    await requirePageEdit("User App");
  } catch (e) {
    return { ok: false, error: errorMessage(e, "You do not have access to this page.") };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  const normalized = normalizeSlide(slide);
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("app_settings").upsert(
      {
        restaurant_id: restaurantId,
        key: SLIDE_SETTINGS_KEY,
        value: normalized,
      },
      { onConflict: "restaurant_id,key" }
    );
    if (error) {
      return { ok: false, error: errorMessage(error, "Could not save the slide setting.") };
    }
    return { ok: true, slide: normalized };
  } catch {
    return { ok: false, error: "Could not save the slide setting." };
  }
}
