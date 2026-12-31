/**
 * Home screen tab bar visibility rules.
 *
 * Run: node --test src/lib/home-tabs.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  DEFAULT_TAB_EMOJI,
  HOME_TABS_ENABLED_SETTINGS_KEY,
  defaultHomeTabsVisibility,
  draftFromRows,
  homeTabsDirty,
  homeTabsVisibilityPayload,
  newTabDraft,
  normalizeHomeTabsVisibility,
  normalizeTabDraftInput,
  planHomeTabChanges,
} from "./home-tabs.ts";

test("the tab bar is visible until the owner turns it off", () => {
  assert.equal(HOME_TABS_ENABLED_SETTINGS_KEY, "home_tabs_enabled");
  assert.deepEqual(defaultHomeTabsVisibility(), { enabled: true });
  assert.deepEqual(normalizeHomeTabsVisibility(undefined), { enabled: true });
  assert.deepEqual(normalizeHomeTabsVisibility(null), { enabled: true });
  assert.deepEqual(normalizeHomeTabsVisibility({}), { enabled: true });
});

test("accepts the stored object shape and both legacy shapes", () => {
  assert.deepEqual(normalizeHomeTabsVisibility({ enabled: false }), {
    enabled: false,
  });
  assert.deepEqual(normalizeHomeTabsVisibility(false), { enabled: false });
  assert.deepEqual(normalizeHomeTabsVisibility("false"), { enabled: false });
  assert.deepEqual(
    normalizeHomeTabsVisibility('{"enabled":true}'),
    { enabled: true }
  );
});

test("unreadable values fall back to visible, never to a hidden bar", () => {
  assert.deepEqual(normalizeHomeTabsVisibility({ enabled: "no" }), {
    enabled: true,
  });
  assert.deepEqual(normalizeHomeTabsVisibility("{not json"), { enabled: true });
  assert.deepEqual(normalizeHomeTabsVisibility(42), { enabled: true });
});

test("the saved payload is stable", () => {
  assert.deepEqual(homeTabsVisibilityPayload(false), { enabled: false });
  assert.deepEqual(homeTabsVisibilityPayload(true), { enabled: true });
});

/* -------------------------------------------------------------------------- */
/* Draft + "Save changes"                                                     */
/* -------------------------------------------------------------------------- */

const SAVED = draftFromRows([
  { id: "a", name: "Restaurant", emoji: "icon:restaurant_rounded" },
  { id: "b", name: "Breakfast", emoji: "icon:free_breakfast_rounded" },
  { id: "c", name: "Sweets", emoji: "🍰" },
]);

test("saved rows become a draft with ids and cities", () => {
  assert.deepEqual(
    SAVED.map((row) => [row.clientId, row.id, row.name, row.emoji]),
    [
      ["a", "a", "Restaurant", "icon:restaurant_rounded"],
      ["b", "b", "Breakfast", "icon:free_breakfast_rounded"],
      ["c", "c", "Sweets", "🍰"],
    ]
  );
  assert.equal(SAVED[0].cityIds, null);
});

test("an untouched draft is not dirty", () => {
  assert.equal(homeTabsDirty(SAVED, draftFromRows([
    { id: "a", name: "Restaurant", emoji: "icon:restaurant_rounded" },
    { id: "b", name: "Breakfast", emoji: "icon:free_breakfast_rounded" },
    { id: "c", name: "Sweets", emoji: "🍰" },
  ])), false);
});

test("renaming, re-iconing, reordering or city changes mark the draft dirty", () => {
  const renamed = SAVED.map((row) =>
    row.id === "a" ? { ...row, name: "Dining" } : row
  );
  assert.equal(homeTabsDirty(SAVED, renamed), true);

  const reiconed = SAVED.map((row) =>
    row.id === "c" ? { ...row, emoji: "🍦" } : row
  );
  assert.equal(homeTabsDirty(SAVED, reiconed), true);

  assert.equal(homeTabsDirty(SAVED, [SAVED[1], SAVED[0], SAVED[2]]), true);

  const scoped = SAVED.map((row) =>
    row.id === "b" ? { ...row, cityIds: ["indore"] } : row
  );
  assert.equal(homeTabsDirty(SAVED, scoped), true);

  // City order is irrelevant…
  assert.equal(
    homeTabsDirty(
      SAVED.map((row) =>
        row.id === "b" ? { ...row, cityIds: ["indore", "bhopal"] } : row
      ),
      SAVED.map((row) =>
        row.id === "b" ? { ...row, cityIds: ["bhopal", "indore"] } : row
      )
    ),
    false
  );
  // …but a different set is a real change.
  assert.equal(
    homeTabsDirty(
      scoped,
      SAVED.map((row) =>
        row.id === "b" ? { ...row, cityIds: ["indore", "bhopal"] } : row
      )
    ),
    true
  );
});

test("plan: a pure reorder only rewrites positions", () => {
  const draft = [SAVED[2], SAVED[0], SAVED[1]];
  const plan = planHomeTabChanges(["a", "b", "c"], draft);

  assert.deepEqual(plan.deleteIds, []);
  assert.deepEqual(plan.inserts, []);
  assert.deepEqual(
    plan.updates.map((u) => [u.id, u.displayOrder]),
    [
      ["c", 0],
      ["a", 1],
      ["b", 2],
    ]
  );
});

test("a color change marks the draft dirty, a null/empty one is stable", () => {
  const colored = SAVED.map((row) =>
    row.id === "a" ? { ...row, color: "#7A1240" } : row
  );
  assert.equal(homeTabsDirty(SAVED, colored), true);

  const restored = colored.map((row) =>
    row.id === "a" ? { ...row, color: null } : row
  );
  assert.equal(homeTabsDirty(SAVED, restored), false);

  // Empty string from the UI is treated the same as null.
  const emptied = SAVED.map((row) =>
    row.id === "b" ? { ...row, color: "" } : row
  );
  assert.equal(homeTabsDirty(SAVED, emptied), false);
});

test("plan: a new tab is inserted at its draft position, saved rows kept", () => {
  const draft = [SAVED[0], newTabDraft("Pizza", "🍕", null, "tmp-1"), SAVED[1], SAVED[2]];
  const plan = planHomeTabChanges(["a", "b", "c"], draft);

  assert.deepEqual(plan.deleteIds, []);
  assert.deepEqual(plan.inserts, [
    {
      name: "Pizza",
      emoji: "🍕",
      color: null,
      cityIds: null,
      visible: true,
      displayOrder: 1,
    },
  ]);
  assert.deepEqual(
    plan.updates.map((u) => [u.id, u.displayOrder]),
    [
      ["a", 0],
      ["b", 2],
      ["c", 3],
    ]
  );
});

test("plan: removed rows are deleted and survivors resequenced", () => {
  const draft = [SAVED[2]];
  const plan = planHomeTabChanges(["a", "b", "c"], draft);

  assert.deepEqual(plan.deleteIds, ["a", "b"]);
  assert.deepEqual(plan.inserts, []);
  assert.deepEqual(plan.updates, [
    {
      id: "c",
      name: "Sweets",
      emoji: "🍰",
      color: null,
      cityIds: null,
      visible: true,
      displayOrder: 0,
    },
  ]);
});

test("plan: a rename is an update, never an insert", () => {
  const draft = SAVED.map((row) =>
    row.id === "b" ? { ...row, name: "Nashta", emoji: "🥞" } : row
  );
  const plan = planHomeTabChanges(["a", "b", "c"], draft);

  assert.deepEqual(plan.inserts, []);
  assert.deepEqual(plan.deleteIds, []);
  assert.deepEqual(plan.updates[1], {
    id: "b",
    name: "Nashta",
    emoji: "🥞",
    color: null,
    cityIds: null,
    visible: true,
    displayOrder: 1,
  });
});

test("plan: a color change is an update that carries the new hex", () => {
  const draft = SAVED.map((row) =>
    row.id === "a" ? { ...row, color: "#1F4FFF" } : row
  );
  const plan = planHomeTabChanges(["a", "b", "c"], draft);

  assert.deepEqual(plan.inserts, []);
  assert.deepEqual(plan.deleteIds, []);
  assert.deepEqual(plan.updates[0], {
    id: "a",
    name: "Restaurant",
    emoji: "icon:restaurant_rounded",
    color: "#1F4FFF",
    cityIds: null,
    visible: true,
    displayOrder: 0,
  });
});

test("every tab the draft keeps is written with its position", () => {
  const draft = [SAVED[0], SAVED[1], SAVED[2]];
  const plan = planHomeTabChanges(["a", "b", "c"], draft);
  assert.deepEqual(
    plan.updates.map((u) => u.displayOrder),
    [0, 1, 2]
  );
  assert.equal(plan.updates.length, draft.length);
});

test("hiding a tab marks the draft dirty and the plan carries it", () => {
  const hidden = SAVED.map((row) =>
    row.id === "b" ? { ...row, visible: false } : row
  );
  assert.equal(homeTabsDirty(SAVED, hidden), true);

  const plan = planHomeTabChanges(["a", "b", "c"], hidden);
  assert.deepEqual(plan.updates[1], {
    id: "b",
    name: "Breakfast",
    emoji: "icon:free_breakfast_rounded",
    color: null,
    cityIds: null,
    visible: false,
    displayOrder: 1,
  });

  // Un-hiding restores the untouched state (matches the saved baseline).
  assert.equal(
    homeTabsDirty(
      SAVED,
      hidden.map((row) => ({ ...row, visible: true }))
    ),
    false
  );
});

test("draft input keeps the visible flag, missing flag means visible", () => {
  const parsed = normalizeTabDraftInput([
    { id: "a", name: "Restaurant", emoji: "🍴", visible: false },
    { name: "Sweets", emoji: "🍰" },
  ]);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.rows[0].visible, false);
  assert.equal(parsed.rows[1].visible, true);
});

test("the server reader rejects payloads the page could not produce", () => {
  assert.equal(normalizeTabDraftInput(undefined).ok, false);
  assert.equal(normalizeTabDraftInput("nope").ok, false);
  assert.equal(normalizeTabDraftInput([{ name: "   " }]).ok, false);
  assert.equal(
    normalizeTabDraftInput([{ name: "x".repeat(41) }]).ok,
    false
  );
  assert.equal(
    normalizeTabDraftInput([
      { id: "a", name: "One" },
      { id: "a", name: "Two" },
    ]).ok,
    false
  );
});

test("the server reader trims, defaults and de-duplicates", () => {
  const parsed = normalizeTabDraftInput([
    {
      id: "  a  ",
      name: "  Starters  ",
      emoji: "  ",
      cityIds: ["indore", "indore", "  ", "bhopal"],
    },
    { name: "Pizza" },
  ]);

  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  assert.deepEqual(parsed.rows[0], {
    clientId: "a",
    id: "a",
    name: "Starters",
    emoji: DEFAULT_TAB_EMOJI,
    cityIds: ["indore", "bhopal"],
    color: null,
    visible: true,
  });
  assert.equal(parsed.rows[1].id, null);
  assert.equal(parsed.rows[1].emoji, DEFAULT_TAB_EMOJI);
  assert.equal(parsed.rows[1].cityIds, null);
  assert.equal(parsed.rows[1].color, null);
});

test("the server reader normalizes tab colors and rejects malformed ones", () => {
  const ok = normalizeTabDraftInput([
    { name: "A", color: "#abc" },
    { name: "B", color: " f12D35 " },
    { name: "C", color: "" },
    { name: "D" },
  ]);
  assert.equal(ok.ok, true);
  if (!ok.ok) return;
  assert.equal(ok.rows[0].color, "#AABBCC");
  assert.equal(ok.rows[1].color, "#F12D35");
  assert.equal(ok.rows[2].color, null);
  assert.equal(ok.rows[3].color, null);

  assert.equal(normalizeTabDraftInput([{ name: "X", color: "maroon" }]).ok, false);
  assert.equal(normalizeTabDraftInput([{ name: "X", color: "#12345" }]).ok, false);
  assert.equal(normalizeTabDraftInput([{ name: "X", color: 42 }]).ok, false);
});
