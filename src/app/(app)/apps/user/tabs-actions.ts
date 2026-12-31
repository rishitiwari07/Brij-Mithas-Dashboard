"use server";

import {
  HOME_TABS_ENABLED_SETTINGS_KEY,
  homeTabsVisibilityPayload,
  normalizeHomeTabsVisibility,
  normalizeTabDraftInput,
  planHomeTabChanges,
  type HomeTabDraft,
} from "@/lib/home-tabs";
import { requirePageEdit, requirePageLevel } from "@/lib/require-access";
import { createClient } from "@/lib/supabase/server";
import { sanitizeSvgText, MAX_SVG_BYTES } from "@/lib/tab-icon";
import { deleteFile } from "@/lib/r2";

const TABLE = "home_tabs";
const SETTINGS_TABLE = "app_settings";
const PAGE = "User App";

export interface HomeTab {
  id: string;
  name: string;
  emoji: string;
  display_order: number;
  /** Per-tab fill color (#RRGGBB), or null for the built-in palette. */
  color: string | null;
  /** Restriction allow-list; null = visible in every city. */
  city_ids: string[] | null;
  /** False = hidden from the customer app. */
  is_visible: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * Server-side icon guard: reject oversized / unsafe SVG before it hits the DB.
 * URLs and short legacy tokens pass through.
 */
function validateIconValue(emoji: string): { ok: true; value: string } | { ok: false; error: string } {
  const v = emoji.trim() || "🍴";
  const byteLen = new TextEncoder().encode(v).length;

  if (/^(?:<\?xml\b[^>]*\?>\s*)?<svg[\s>]/i.test(v) || v.startsWith("data:image/svg+xml")) {
    if (byteLen > MAX_SVG_BYTES * 1.5) {
      return { ok: false, error: "SVG must be 100 KB or smaller." };
    }
    let svg = v;
    if (v.startsWith("data:image/svg+xml")) {
      try {
        const prefixB = "data:image/svg+xml;base64,";
        if (v.startsWith(prefixB)) {
          const bin = atob(v.slice(prefixB.length).replace(/\s+/g, ""));
          const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
          svg = new TextDecoder("utf-8").decode(bytes);
        } else {
          const match = v.match(/^data:image\/svg\+xml(?:;[^,]*)?,(.*)$/i);
          if (!match) return { ok: false, error: "Invalid SVG data URL." };
          svg = decodeURIComponent(match[1]);
        }
      } catch {
        return { ok: false, error: "Invalid SVG data URL." };
      }
    }
    const sanitized = sanitizeSvgText(svg);
    if (!sanitized.ok) return { ok: false, error: sanitized.error };
    return { ok: true, value: v };
  }

  if (/^https?:\/\//i.test(v)) {
    try {
      const u = new URL(v);
      if (u.protocol !== "https:" && u.protocol !== "http:") {
        return { ok: false, error: "Invalid icon URL." };
      }
    } catch {
      return { ok: false, error: "Invalid icon URL." };
    }
    return { ok: true, value: v };
  }

  // Legacy tokens / emoji / component names — keep short
  if (byteLen > 512) {
    return { ok: false, error: "Invalid icon value." };
  }
  return { ok: true, value: v };
}

async function listTabs(): Promise<HomeTab[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from(TABLE)
    .select("*")
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true });
  return (data ?? []) as HomeTab[];
}

async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" && data ? data : null;
}

/**
 * Whether the whole home-screen tab bar is shown. Stored in the existing
 * per-tenant `app_settings` row, so no schema change is involved. Missing row
 * means ON, preserving the pre-toggle behaviour.
 */
export async function getHomeTabsVisibilityAction(): Promise<{
  ok: boolean;
  enabled?: boolean;
  error?: string;
}> {
  try {
    await requirePageLevel(PAGE, "view");
  } catch (e) {
    return {
      ok: false,
      error:
        e instanceof Error && e.message
          ? e.message
          : "You cannot view the User App configuration.",
    };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from(SETTINGS_TABLE)
      .select("value")
      .eq("restaurant_id", restaurantId)
      .eq("key", HOME_TABS_ENABLED_SETTINGS_KEY)
      .maybeSingle();

    if (error) {
      return { ok: false, error: "Could not load the tab bar setting." };
    }

    return {
      ok: true,
      enabled: normalizeHomeTabsVisibility(
        (data as { value?: unknown } | null)?.value
      ).enabled,
    };
  } catch {
    return { ok: false, error: "Could not load the tab bar setting." };
  }
}

/**
 * Toggles one tab's own visibility and saves it immediately (independent of
 * the draft/Save-changes flow, so hiding a tab survives a page reload). Only
 * the `is_visible` column changes — names, icons, order and cities are never
 * touched here.
 */
export async function setHomeTabVisibilityAction(input: unknown): Promise<{
  ok: boolean;
  tab?: HomeTab;
  error?: string;
}> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return {
      ok: false,
      error:
        e instanceof Error && e.message
          ? e.message
          : "You cannot change the User App configuration.",
    };
  }

  const raw = input as { id?: unknown; visible?: unknown } | null;
  const id = typeof raw?.id === "string" ? raw.id.trim() : "";
  if (!id) {
    return { ok: false, error: "A tab id is required." };
  }
  if (typeof raw?.visible !== "boolean") {
    return { ok: false, error: "Tab visibility must be on or off." };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from(TABLE)
      .update({ is_visible: raw.visible, updated_at: new Date().toISOString() })
      .eq("restaurant_id", restaurantId)
      .eq("id", id);
    if (error) {
      return { ok: false, error: "Could not save the tab visibility." };
    }

    const { data, error: readError } = await supabase
      .from(TABLE)
      .select("*")
      .eq("restaurant_id", restaurantId)
      .eq("id", id)
      .maybeSingle();
    if (readError || !data) {
      return {
        ok: false,
        error: "The tab was updated but could not be reloaded. Refresh the page.",
      };
    }
    return { ok: true, tab: data as HomeTab };
  } catch {
    return { ok: false, error: "Could not save the tab visibility." };
  }
}

/**
 * Turns the whole home-screen tab bar ON or OFF. Names, icons and order stay
 * in `home_tabs` untouched, so switching back ON restores the same bar.
 */
export async function setHomeTabsVisibilityAction(
  enabled: boolean
): Promise<{ ok: boolean; enabled?: boolean; error?: string }> {  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return {
      ok: false,
      error:
        e instanceof Error && e.message
          ? e.message
          : "You cannot change the User App configuration.",
    };
  }

  if (typeof enabled !== "boolean") {
    return { ok: false, error: "Tab bar visibility must be on or off." };
  }

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.from(SETTINGS_TABLE).upsert(
      {
        restaurant_id: restaurantId,
        key: HOME_TABS_ENABLED_SETTINGS_KEY,
        value: homeTabsVisibilityPayload(enabled),
      },
      { onConflict: "restaurant_id,key" }
    );

    if (error) {
      return { ok: false, error: "Could not save the tab bar setting." };
    }

    // Verify the persisted value instead of trusting the client-side state.
    const { data, error: readError } = await supabase
      .from(SETTINGS_TABLE)
      .select("value")
      .eq("restaurant_id", restaurantId)
      .eq("key", HOME_TABS_ENABLED_SETTINGS_KEY)
      .maybeSingle();

    if (readError || !data) {
      return {
        ok: false,
        error:
          "The setting was saved but could not be reloaded. Refresh the page.",
      };
    }

    return {
      ok: true,
      enabled: normalizeHomeTabsVisibility(
        (data as { value?: unknown }).value
      ).enabled,
    };
  } catch {
    return { ok: false, error: "Could not save the tab bar setting." };
  }
}

export async function getHomeTabsAction(): Promise<{
  ok: boolean;
  tabs?: HomeTab[];
  error?: string;
}> {
  await requirePageLevel("User App", "view");
  try {
    return { ok: true, tabs: await listTabs() };
  } catch {
    return { ok: false, error: "Failed to load tabs." };
  }
}

/**
 * Applies the entire draft in one go — this is what the page's **Save
 * changes** button calls.
 *
 * Removed rows are deleted, renamed/re-iconed/reordered rows are updated, new
 * rows are inserted, and every surviving row is written with its draft
 * position. The customer app reads `home_tabs` in `display_order`, so it only
 * ever sees finished edits (one reload after saving), never a half-applied
 * state. Existing actions that wrote one row per click are gone: there is now
 * exactly one write path.
 */
export async function saveHomeTabsAction(draft: unknown): Promise<{
  ok: boolean;
  tabs?: HomeTab[];
  error?: string;
}> {
  try {
    await requirePageEdit(PAGE);
  } catch (e) {
    return {
      ok: false,
      error:
        e instanceof Error && e.message
          ? e.message
          : "You cannot change the User App configuration.",
    };
  }

  const parsed = normalizeTabDraftInput(draft);
  if (!parsed.ok) return { ok: false, error: parsed.error };

  const restaurantId = await currentRestaurantId();
  if (!restaurantId) {
    return { ok: false, error: "Your restaurant could not be resolved." };
  }

  // Re-run the icon guard on the server; the browser is never trusted.
  const rows: HomeTabDraft[] = [];
  for (const row of parsed.rows) {
    const icon = validateIconValue(row.emoji);
    if (!icon.ok) return { ok: false, error: icon.error };
    rows.push({ ...row, emoji: icon.value });
  }

  try {
    const supabase = await createClient();
    const existing = await listTabs();
    const plan = planHomeTabChanges(
      existing.map((tab) => tab.id),
      rows
    );

    if (plan.deleteIds.length > 0) {
      // Per-tab overrides (`home_tab_configs`) cascade-delete with their tab.
      // Collect the R2 keys they referenced so the objects can be removed
      // AFTER the delete commits — never before.
      const { data: tabConfigs } = await supabase
        .from("home_tab_configs")
        .select("object_key, banner_object_key")
        .in("tab_id", plan.deleteIds);
      const mediaKeys = (
        (tabConfigs ?? []) as Array<{
          object_key: string | null;
          banner_object_key: string | null;
        }>
      ).flatMap((row) => [row.object_key, row.banner_object_key]).filter(
        (key): key is string => Boolean(key)
      );

      const { error } = await supabase
        .from(TABLE)
        .delete()
        .in("id", plan.deleteIds);
      if (error) return { ok: false, error: "Failed to remove tabs." };

      for (const key of mediaKeys) {
        try {
          await deleteFile(key);
        } catch (e) {
          console.error("[R2 HOME TAB CONFIG MEDIA DELETE FAILED]", key, e);
          // Best effort: any remaining orphan is cleaned by the next save's GC.
        }
      }
    }

    for (const update of plan.updates) {
      const { error } = await supabase
        .from(TABLE)
        .update({
          name: update.name,
          emoji: update.emoji,
          color: update.color,
          city_ids: update.cityIds,
          is_visible: update.visible,
          display_order: update.displayOrder,
          updated_at: new Date().toISOString(),
        })
        .eq("id", update.id);
      if (error) {
        return { ok: false, error: `Failed to save "${update.name}".` };
      }
    }

    if (plan.inserts.length > 0) {
      const { error } = await supabase.from(TABLE).insert(
        plan.inserts.map((insert) => ({
          name: insert.name,
          emoji: insert.emoji,
          color: insert.color,
          city_ids: insert.cityIds,
          is_visible: insert.visible,
          display_order: insert.displayOrder,
        }))
      );
      if (error) return { ok: false, error: "Failed to add the new tabs." };
    }

    // Read back what actually persisted so the page's baseline is the truth.
    const saved = await listTabs();
    if (saved.length !== rows.length) {
      return {
        ok: false,
        error: "The tabs were saved but could not be reloaded. Refresh the page.",
      };
    }
    return { ok: true, tabs: saved };
  } catch {
    return { ok: false, error: "Failed to save the tabs." };
  }
}
