/**
 * Offer Cards catalog + row shaping.
 *
 * Pure module (no React/lucide imports) so the dashboard's node test runner
 * can assert the merge rules without a browser bundle.
 */

/** The app's chips, in display order. Keys are stable identifiers. */
export const FILTER_CHIP_DEFAULTS = [
  { key: "under_99", label: "Under ₹99" },
  { key: "under_149", label: "Under ₹149" },
  { key: "under_199", label: "Under ₹199" },
  { key: "under_299", label: "Under ₹299" },
  { key: "under_399", label: "Under ₹399" },
  { key: "under_499", label: "Under ₹499" },
  { key: "veg_only", label: "Veg Only" },
  { key: "non_veg", label: "Non-Veg" },
  { key: "vegan", label: "Vegan" },
  { key: "ratings_4", label: "4+ Ratings" },
  { key: "ratings_4_5", label: "4.5+ Ratings" },
  { key: "best_sellers", label: "Best Sellers" },
  { key: "most_popular", label: "Most Popular" },
  { key: "trending_now", label: "Trending Now" },
  { key: "customer_favorites", label: "Customer Favorites" },
  { key: "highly_recommended", label: "Highly Recommended" },
  { key: "new_arrivals", label: "New Arrivals" },
  { key: "under_15_min", label: "Under 15 Minutes" },
  { key: "under_30_min", label: "Under 30 Minutes" },
  { key: "free_delivery", label: "Free Delivery" },
  { key: "todays_deals", label: "Today's Deals" },
  { key: "best_deals", label: "Best Deals" },
] as const;

export type FilterChipKey = (typeof FILTER_CHIP_DEFAULTS)[number]["key"];

/** The catalog keys in default order — the whitelist a saved order is checked against. */
export const FILTER_CHIP_KEYS: readonly string[] = FILTER_CHIP_DEFAULTS.map((chip) => chip.key);

const CHIP_KEY_SET: ReadonlySet<string> = new Set(FILTER_CHIP_KEYS);

export interface FilterChipRow {
  key: string;
  defaultLabel: string;
  /** Displayed name (dashboard rename or the catalog default). */
  name: string;
  /** Visible in the customer app right now. */
  isActive: boolean;
  /** Part of the restaurant's card list (false = deleted, add it back). */
  isListed: boolean;
}

/** Saved state for one chip: the row in `filter_chip_names`. */
export interface FilterChipOverride {
  name: string;
  isActive: boolean;
  isRemoved: boolean;
  /** Saved rail position; null = never reordered (catalog order applies). */
  displayOrder: number | null;
}

/**
 * Merges saved overrides onto the fixed catalog.
 *
 * A chip with no saved row uses the default name, stays listed and stays
 * active — the same behavior the app has when nothing was customized.
 *
 * The returned array is the dashboard list order: listed cards first, in the
 * restaurant's saved sequence, then the removed cards (the Add list). Cards
 * without a saved position keep the catalog order after the positioned ones,
 * so adding a chip to the catalog later never disturbs an existing sequence.
 */
export function buildFilterChipRows(
  overrides: ReadonlyMap<string, FilterChipOverride>
): FilterChipRow[] {
  const shaped = FILTER_CHIP_DEFAULTS.map((chip, catalogIndex) => {
    const override = overrides.get(chip.key);
    const row: FilterChipRow = {
      key: chip.key,
      defaultLabel: chip.label,
      name: override?.name?.trim() ? override.name : chip.label,
      isActive: override ? override.isActive : true,
      isListed: override ? !override.isRemoved : true,
    };
    return { catalogIndex, position: override?.displayOrder ?? null, row };
  });

  shaped.sort((a, b) => {
    if (a.row.isListed !== b.row.isListed) return a.row.isListed ? -1 : 1;
    if (a.position !== null && b.position !== null && a.position !== b.position) {
      return a.position - b.position;
    }
    if (a.position !== null && b.position === null) return -1;
    if (a.position === null && b.position !== null) return 1;
    return a.catalogIndex - b.catalogIndex;
  });

  return shaped.map((entry) => entry.row);
}

/**
 * A drag-save is only accepted when it names known chip keys, once each. It may
 * be a subset of the catalog (the restaurant can delete cards) but never empty.
 */
export function isValidFilterChipOrder(value: unknown): value is string[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > FILTER_CHIP_KEYS.length) {
    return false;
  }
  const seen = new Set<string>();
  for (const key of value) {
    if (typeof key !== "string" || !CHIP_KEY_SET.has(key) || seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

/** Chips shown in the dashboard list (the restaurant's current rail). */
export function listedChips(rows: readonly FilterChipRow[]): FilterChipRow[] {
  return rows.filter((row) => row.isListed);
}

/** Chips removed from the list and available to add back. */
export function availableChips(rows: readonly FilterChipRow[]): FilterChipRow[] {
  return rows.filter((row) => !row.isListed);
}
