"use server";

import { createClient } from "@/lib/supabase/server";
import { currentPagePermissions, requirePageEdit } from "@/lib/require-access";
import { canViewPage } from "@/lib/page-access";

/**
 * Section 1 — Category Rail configuration for the User App.
 *
 * A restaurant can decide how many category cards its rail shows in line 1
 * and line 2, and in which order the categories appear. Stored as one
 * per-tenant `app_settings` row (key `user_app_section_1`), scoped to the
 * caller's own restaurant — the same mechanism the hub card order uses.
 * Writes need `edit` on the User App page.
 */

const PAGE = "User App";
const KEY = "user_app_section_1";

const MAX_SEQUENCE = 200;

/** Any member who can view the page may read the configuration. */
async function requirePageView(): Promise<void> {
  const permissions = await currentPagePermissions();
  if (!canViewPage(permissions, PAGE)) {
    throw new Error("You do not have access to this page.");
  }
}

export interface SectionOneCategory {
  id: string;
  name: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
}

export interface SectionOneConfig {
  version: 1;
  /** How many sequence items line 1 shows. */
  row1Count: number;
  /** How many sequence items line 2 shows. */
  row2Count: number;
  /** The full ordered category id list; rows slice this sequence. */
  sequence: string[];
  /**
   * Per-category tab assignment (category id → tab ids). A category can be
   * assigned to several tabs, but never twice within one tab (lists are
   * deduped on save). Tabs are the saved Home Screen Tabs.
   */
  tabAssignments?: Record<string, string[]>;
}

export interface SectionOneTab {
  id: string;
  name: string;
}

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" && data ? data : null;
}

/** All menu categories for the caller's restaurant, in the rail's order. */
export async function getSectionOneCategoriesAction(): Promise<{
  ok: boolean;
  categories?: SectionOneCategory[];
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
    const { data, error } = await supabase
      .from("menu_categories")
      .select("id,name,image_url,sort_order,is_active")
      .eq("restaurant_id", restaurantId)
      .order("sort_order", { ascending: true })
      .limit(200);

    if (error) {
      console.error("[SECTION 1] category read failed", error);
      return { ok: false, error: "Could not load your menu categories." };
    }

    const categories: SectionOneCategory[] = ((data ?? []) as Record<string, unknown>[])
      .map((row) => ({
        id: String(row.id ?? ""),
        name: typeof row.name === "string" ? row.name : "",
        imageUrl: typeof row.image_url === "string" ? row.image_url : "",
        sortOrder: typeof row.sort_order === "number" ? row.sort_order : 0,
        isActive: row.is_active !== false,
      }))
      .filter((c) => c.id);
    return { ok: true, categories };
  } catch {
    return { ok: false, error: "Could not load your menu categories." };
  }
}

/** The saved Home Screen Tabs for the caller's restaurant, in display order. */
export async function getSectionOneTabsAction(): Promise<{
  ok: boolean;
  tabs?: SectionOneTab[];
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

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("home_tabs")
      .select("id,name")
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) {
      console.error("[SECTION 1] tab read failed", error);
      return { ok: false, error: "Could not load your tabs." };
    }
    const tabs: SectionOneTab[] = ((data ?? []) as Record<string, unknown>[])
      .flatMap((row) => {
        const id = typeof row.id === "string" ? row.id.trim() : "";
        if (!id) return [];
        return [{ id, name: typeof row.name === "string" ? row.name : "" }];
      });
    return { ok: true, tabs };
  } catch {
    return { ok: false, error: "Could not load your tabs." };
  }
}

/**
 * The saved Section 1 config, or null when the restaurant has never saved one
 * (the page then works from a default split of its categories).
 */
export async function getSectionOneConfigAction(): Promise<{
  ok: boolean;
  config?: SectionOneConfig | null;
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
    const { data, error } = await supabase
      .from("app_settings")
      .select("value")
      .eq("restaurant_id", restaurantId)
      .eq("key", KEY)
      .maybeSingle();

    if (error || !data) return { ok: true, config: null };

    const value = (data as { value?: unknown }).value as
      | Partial<SectionOneConfig>
      | undefined;
    if (!value || typeof value !== "object") return { ok: true, config: null };

    const sequence = Array.isArray(value.sequence)
      ? value.sequence.filter((id): id is string => typeof id === "string" && id !== "")
      : [];

    const tabAssignments: Record<string, string[]> = {};
    const rawAssignments = value.tabAssignments;
    if (rawAssignments && typeof rawAssignments === "object") {
      for (const [categoryId, tabIds] of Object.entries(rawAssignments)) {
        if (!categoryId || !Array.isArray(tabIds)) continue;
        const cleaned = [
          ...new Set(
            tabIds.filter((t): t is string => typeof t === "string" && t !== "")
          ),
        ];
        if (cleaned.length > 0) tabAssignments[categoryId] = cleaned;
      }
    }

    return {
      ok: true,
      config: {
        version: 1,
        row1Count: Number.isInteger(value.row1Count) ? (value.row1Count as number) : 0,
        row2Count: Number.isInteger(value.row2Count) ? (value.row2Count as number) : 0,
        sequence,
        ...(Object.keys(tabAssignments).length > 0 ? { tabAssignments } : {}),
      },
    };
  } catch {
    return { ok: true, config: null };
  }
}

/**
 * Persists the Section 1 config. The payload is validated and reconciled
 * against this restaurant's real categories before anything is stored.
 */
export async function saveSectionOneConfigAction(
  input: unknown
): Promise<{ ok: boolean; config?: SectionOneConfig; error?: string }> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "You cannot change the Section 1 configuration.",
    };
  }

  const raw = input as Partial<SectionOneConfig> | null | undefined;
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "The configuration payload is invalid." };
  }

  const sequence = Array.isArray(raw.sequence)
    ? raw.sequence.filter((id): id is string => typeof id === "string" && id.trim() !== "")
    : [];
  if (sequence.length === 0) {
    return { ok: false, error: "Choose at least one category." };
  }
  if (sequence.length > MAX_SEQUENCE) {
    return { ok: false, error: `At most ${MAX_SEQUENCE} categories are allowed.` };
  }
  if (new Set(sequence).size !== sequence.length) {
    return { ok: false, error: "A category appears more than once in the sequence." };
  }

  const row1Count = Number.isInteger(raw.row1Count) ? (raw.row1Count as number) : 0;
  const row2Count = Number.isInteger(raw.row2Count) ? (raw.row2Count as number) : 0;
  if (row1Count < 0 || row2Count < 0) {
    return { ok: false, error: "Line counts cannot be negative." };
  }
  if (row1Count + row2Count > sequence.length) {
    return { ok: false, error: "The two line counts together exceed the number of chosen categories." };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  try {
    const supabase = await createClient();
    const [{ data: rows, error: rowsError }, { data: tabRows, error: tabsError }] =
      await Promise.all([
        supabase
          .from("menu_categories")
          .select("id")
          .eq("restaurant_id", restaurantId)
          .limit(200),
        supabase
          .from("home_tabs")
          .select("id")
          .order("display_order", { ascending: true })
          .order("created_at", { ascending: true }),
      ]);
    if (rowsError) {
      console.error("[SECTION 1] category verification failed", rowsError);
      return { ok: false, error: "Could not verify your menu categories." };
    }
    if (tabsError) {
      console.error("[SECTION 1] tab verification failed", tabsError);
      return { ok: false, error: "Could not verify your tabs." };
    }

    const validIds = new Set((rows ?? []).map((r) => String((r as { id: string }).id)));
    const unknown = sequence.filter((id) => !validIds.has(id));
    if (unknown.length > 0) {
      return { ok: false, error: "Some selected categories no longer exist. Refresh and try again." };
    }

    // Tab assignments: category id -> unique tab ids. Unknown tabs/categories
    // are dropped; a category's list is deduped so it can never repeat inside
    // one tab.
    const validTabIds = new Set((tabRows ?? []).map((r) => String((r as { id: string }).id)));
    const tabAssignments: Record<string, string[]> = {};
    const rawAssignments = raw.tabAssignments;
    if (rawAssignments && typeof rawAssignments === "object") {
      for (const [categoryId, tabIds] of Object.entries(rawAssignments)) {
        if (!categoryId || !validIds.has(categoryId) || !Array.isArray(tabIds)) continue;
        const cleaned = [
          ...new Set(
            tabIds.filter(
              (t): t is string => typeof t === "string" && validTabIds.has(t)
            )
          ),
        ];
        if (cleaned.length > 0) tabAssignments[categoryId] = cleaned;
      }
    }

    const config: SectionOneConfig = {
      version: 1,
      row1Count,
      row2Count,
      sequence,
      ...(Object.keys(tabAssignments).length > 0 ? { tabAssignments } : {}),
    };
    const { error } = await supabase.from("app_settings").upsert(
      { restaurant_id: restaurantId, key: KEY, value: config },
      { onConflict: "restaurant_id,key" }
    );
    if (error) {
      console.error("[SECTION 1] save failed", error);
      return { ok: false, error: "Could not save the Section 1 configuration. Please try again." };
    }

    return { ok: true, config };
  } catch {
    return { ok: false, error: "Could not save the Section 1 configuration. Please try again." };
  }
}
