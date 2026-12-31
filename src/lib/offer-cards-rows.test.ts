import assert from "node:assert";
import {
  FILTER_CHIP_DEFAULTS,
  FILTER_CHIP_KEYS,
  availableChips,
  buildFilterChipRows,
  isValidFilterChipOrder,
  listedChips,
} from "./offer-cards-rows.ts";
import type { FilterChipOverride } from "./offer-cards-rows.ts";

/** Builds the saved-row map the same way the server action does. */
function overridesFrom(entries: [string, Partial<FilterChipOverride>][]) {
  const map = new Map<string, FilterChipOverride>();
  for (const [key, patch] of entries) {
    const chip = FILTER_CHIP_DEFAULTS.find((c) => c.key === key);
    assert.ok(chip, `unknown catalog key in test: ${key}`);
    map.set(key, {
      name: patch.name ?? chip.label,
      isActive: patch.isActive ?? true,
      isRemoved: patch.isRemoved ?? false,
      displayOrder: patch.displayOrder ?? null,
    });
  }
  return map;
}

// The catalog keeps every chip key unique and stable.
assert.equal(FILTER_CHIP_DEFAULTS.length, 22);
assert.equal(new Set(FILTER_CHIP_DEFAULTS.map((c) => c.key)).size, 22);

// ---------------------------------------------------------------------------
// No saved rows: untouched defaults (what a restaurant sees on first visit).
// ---------------------------------------------------------------------------
const fresh = buildFilterChipRows(new Map());
assert.equal(fresh.length, FILTER_CHIP_DEFAULTS.length);
assert.deepEqual(
  fresh.map((row) => row.name),
  FILTER_CHIP_DEFAULTS.map((c) => c.label)
);
assert.ok(fresh.every((row) => row.isActive && row.isListed));
assert.deepEqual(listedChips(fresh), fresh);
assert.deepEqual(availableChips(fresh), []);

// ---------------------------------------------------------------------------
// Rename: only the shown name changes; default/hidden/listed stay put.
// ---------------------------------------------------------------------------
const renamed = buildFilterChipRows(overridesFrom([["under_99", { name: "Budget Bites" }]]));
const budget = renamed.find((row) => row.key === "under_99");
assert.ok(budget);
assert.equal(budget.name, "Budget Bites");
assert.equal(budget.defaultLabel, "Under ₹99");
assert.equal(budget.isActive, true);
assert.equal(budget.isListed, true);
// Every other chip is untouched.
assert.equal(renamed.filter((row) => row.name !== row.defaultLabel).length, 1);

// A blank saved name falls back to the catalog default instead of rendering an
// empty chip.
const blankName = buildFilterChipRows(overridesFrom([["veg_only", { name: "   " }]]));
assert.equal(blankName.find((row) => row.key === "veg_only")?.name, "Veg Only");

// ---------------------------------------------------------------------------
// Hide: the chip stays in the restaurant's list, it is just not visible.
// ---------------------------------------------------------------------------
const hidden = buildFilterChipRows(overridesFrom([["ratings_4", { isActive: false }]]));
const ratings4 = hidden.find((row) => row.key === "ratings_4");
assert.ok(ratings4);
assert.equal(ratings4.isActive, false);
assert.equal(ratings4.isListed, true);
assert.ok(listedChips(hidden).some((row) => row.key === "ratings_4"));
assert.equal(availableChips(hidden).length, 0);

// ---------------------------------------------------------------------------
// Delete: removed from the list, hidden in the app, addable again.
// ---------------------------------------------------------------------------
const removed = buildFilterChipRows(
  overridesFrom([["free_delivery", { isActive: false, isRemoved: true }]])
);
const delivery = removed.find((row) => row.key === "free_delivery");
assert.ok(delivery);
assert.equal(delivery.isListed, false);
assert.equal(delivery.isActive, false);
assert.equal(availableChips(removed).length, 1);
assert.deepEqual(
  availableChips(removed).map((row) => row.key),
  ["free_delivery"]
);
assert.equal(listedChips(removed).length, FILTER_CHIP_DEFAULTS.length - 1);

// A removed chip with a stale `is_active` flag is still not listed.
const removedButActive = buildFilterChipRows(
  overridesFrom([["vegan", { isActive: true, isRemoved: true }]])
);
assert.equal(removedButActive.find((row) => row.key === "vegan")?.isListed, false);

// A deleted card keeps its custom name, so adding it back restores the rename.
const removedRenamed = buildFilterChipRows(
  overridesFrom([["todays_deals", { name: "Deal of the Day", isActive: false, isRemoved: true }]])
);
const todaysDeals = availableChips(removedRenamed)[0];
assert.equal(todaysDeals.name, "Deal of the Day");
assert.equal(todaysDeals.defaultLabel, "Today's Deals");

// ---------------------------------------------------------------------------
// Order and unknown rows.
// ---------------------------------------------------------------------------
// Listed/available helpers keep the catalog order, and together cover the
// whole catalog exactly once.
const mixed = buildFilterChipRows(
  overridesFrom([
    ["under_149", { isRemoved: true, isActive: false }],
    ["best_sellers", { isActive: false }],
    ["best_deals", { isRemoved: true, isActive: false }],
  ])
);
const catalogOrder = FILTER_CHIP_DEFAULTS.map((c) => c.key);
const listedKeys = listedChips(mixed).map((row) => row.key);
const availableKeys = availableChips(mixed).map((row) => row.key);
assert.deepEqual(
  listedKeys,
  catalogOrder.filter((key) => !availableKeys.includes(key))
);
assert.deepEqual(availableKeys, ["under_149", "best_deals"]);
assert.equal(listedKeys.length + availableKeys.length, catalogOrder.length);

// Saved rows the catalog no longer knows (for example a retired key) are
// ignored instead of inventing a new chip.
const stale = overridesFrom([["veg_only", { name: "Pure Veg" }]]);
stale.set("retired_chip", { name: "Retired", isActive: true, isRemoved: false, displayOrder: 0 });
const staleRows = buildFilterChipRows(stale);
assert.equal(staleRows.length, FILTER_CHIP_DEFAULTS.length);
assert.ok(!staleRows.some((row) => row.key === "retired_chip"));

// ---------------------------------------------------------------------------
// Drag order (the restaurant's own sequence).
// ---------------------------------------------------------------------------
// Saved positions win; cards with no saved position keep the catalog order and
// follow the positioned ones, so a chip added to the catalog later never
// disturbs an existing sequence.
const ordered = buildFilterChipRows(
  overridesFrom([
    ["best_deals", { displayOrder: 0 }],
    ["veg_only", { displayOrder: 1 }],
    ["under_99", { displayOrder: 2 }],
  ])
);
const orderedKeys = listedChips(ordered).map((row) => row.key);
assert.deepEqual(orderedKeys.slice(0, 3), ["best_deals", "veg_only", "under_99"]);
assert.deepEqual(
  orderedKeys.slice(3),
  catalogOrder.filter((key) => !new Set(orderedKeys.slice(0, 3)).has(key))
);

// Hiding a card keeps its slot, so showing it again does not move it.
const hiddenInOrder = buildFilterChipRows(
  overridesFrom([
    ["best_deals", { displayOrder: 0 }],
    ["veg_only", { displayOrder: 1, isActive: false }],
  ])
);
assert.deepEqual(
  listedChips(hiddenInOrder).slice(0, 2).map((row) => row.key),
  ["best_deals", "veg_only"]
);
assert.equal(listedChips(hiddenInOrder)[1].isActive, false);

// A deleted card keeps its saved slot but leaves the list; the remaining
// sequence is unchanged and the card sits in the Add list.
const removedFromOrder = buildFilterChipRows(
  overridesFrom([
    ["best_deals", { displayOrder: 0 }],
    ["veg_only", { displayOrder: 1, isRemoved: true, isActive: false }],
    ["under_99", { displayOrder: 2 }],
  ])
);
assert.deepEqual(
  listedChips(removedFromOrder).slice(0, 2).map((row) => row.key),
  ["best_deals", "under_99"]
);
assert.deepEqual(
  availableChips(removedFromOrder).map((row) => row.key),
  ["veg_only"]
);

// ---------------------------------------------------------------------------
// A drag-save payload is only valid when it names known keys once each.
// ---------------------------------------------------------------------------
assert.equal(isValidFilterChipOrder([]), false);
assert.equal(isValidFilterChipOrder("under_99"), false);
assert.equal(isValidFilterChipOrder([1, 2]), false);
assert.equal(isValidFilterChipOrder(["nope"]), false);
assert.equal(isValidFilterChipOrder(["under_99", "under_99"]), false);
assert.equal(isValidFilterChipOrder(["under_99"]), true);
assert.equal(isValidFilterChipOrder([...FILTER_CHIP_KEYS]), true);
assert.equal(isValidFilterChipOrder([...FILTER_CHIP_KEYS, "under_99"]), false);

console.log("offer-cards-rows: all assertions passed");
