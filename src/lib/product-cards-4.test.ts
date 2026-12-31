/**
 * Product Cards 4 configuration rules (drives "You May Also Like"; behaviour is
 * identical to Product Cards 2 with the repeat section's copy).
 *
 * Run: node --test src/lib/product-cards-4.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  PRODUCT_CARD_4_CARD_SLOTS,
  PRODUCT_CARD_4_DEFAULT_COLUMNS,
  PRODUCT_CARD_4_DEFAULT_HEADING,
  PRODUCT_CARD_4_DEFAULT_SUBTITLE,
  PRODUCT_CARD_4_MAX_COLUMNS,
  PRODUCT_CARD_4_MIN_COLUMNS,
  PRODUCT_CARDS_4_SETTINGS_KEY,
  autoProductCards4Config,
  defaultProductCards4Config,
  normalizeProductCards4Config,
  productCards4ConfigsEqual,
  seedProductCards4Config,
  validateProductCards4Draft,
} from "./product-cards-4.ts";
import { PRODUCT_CARD_BADGE_PRESETS, PRODUCT_CARD_BADGE_TONES } from "./product-cards.ts";

test("defaults match the You May Also Like copy with a single column", () => {
  const config = defaultProductCards4Config();
  assert.equal(config.heading, PRODUCT_CARD_4_DEFAULT_HEADING);
  assert.equal(config.subtitle, PRODUCT_CARD_4_DEFAULT_SUBTITLE);
  assert.equal(config.subtitleEnabled, true);
  assert.equal(config.subtitleLines, 1);
  assert.equal(config.autoMode, false);
  assert.equal(config.columns, PRODUCT_CARD_4_DEFAULT_COLUMNS);
  assert.deepEqual(config.cards, []);
  assert.equal(PRODUCT_CARDS_4_SETTINGS_KEY, "home_product_cards_4");
});

test("normalization keeps a valid saved configuration", () => {
  const config = normalizeProductCards4Config({
    heading: "  More Picks  ",
    subtitle: "Handpicked for you",
    subtitleEnabled: true,
    subtitleLines: 2,
    subtitleWrap: false,
    autoMode: true,
    columns: 9,
    cards: [
      { itemId: "item-1", badgeTone: "brand", visibility: { mrp: false } },
      { itemId: "item-2" },
    ],
  });
  assert.equal(config.heading, "More Picks");
  assert.equal(config.subtitleLines, 2);
  assert.equal(config.subtitleWrap, false);
  assert.equal(config.autoMode, true);
  // The layout normalizes back to the single hardcoded column.
  assert.equal(config.columns, 1);
  assert.equal(config.cards.length, 2);
  assert.equal(config.cards[0].badgeTone, "brand");
  assert.equal(config.cards[0].visibility.mrp, false);
});

test("invalid stored values fall back instead of crashing the app", () => {
  const config = normalizeProductCards4Config({
    heading: "",
    subtitleLines: 99,
    autoMode: "yes",
    cards: [
      { itemId: "" },
      { itemId: "item-1" },
      { itemId: "item-1" },
      { itemId: "item-2" },
    ],
  });
  assert.equal(config.heading, PRODUCT_CARD_4_DEFAULT_HEADING);
  assert.equal(config.subtitleLines, 3);
  assert.equal(config.autoMode, false);
  assert.equal(config.columns, PRODUCT_CARD_4_MIN_COLUMNS);
  assert.deepEqual(config.cards.map((c) => c.itemId), ["item-1", "item-2"]);
});

test("missing or non-object values use the default configuration", () => {
  assert.deepEqual(normalizeProductCards4Config(null), defaultProductCards4Config());
  assert.deepEqual(normalizeProductCards4Config("nope"), defaultProductCards4Config());
  assert.deepEqual(normalizeProductCards4Config({}), defaultProductCards4Config());
});

test("card list is capped at 9 and columns always normalize to 1", () => {
  const ids = Array.from({ length: 20 }, (_, i) => `item-${i + 1}`);
  const config = normalizeProductCards4Config({
    columns: 99,
    cards: ids.map((itemId) => ({ itemId })),
  });
  assert.equal(config.columns, PRODUCT_CARD_4_MAX_COLUMNS);
  assert.equal(config.cards.length, PRODUCT_CARD_4_CARD_SLOTS);
  assert.equal(new Set(config.cards.map((c) => c.itemId)).size, 9);
});

test("first-run seed uses real item ids, capped at 9, and never persists", () => {
  const config = seedProductCards4Config(["a", "b", "a", "c"]);
  assert.deepEqual(
    config.cards.map((c) => c.itemId),
    ["a", "b", "c"]
  );
  assert.equal(config.columns, PRODUCT_CARD_4_DEFAULT_COLUMNS);
  assert.equal(config.autoMode, false);
});

test("auto mode builds 9 random cards with a different badge each", () => {
  const base = {
    ...defaultProductCards4Config(),
    heading: "More Picks",
  };
  const ids = Array.from({ length: 24 }, (_, i) => `item-${i + 1}`);
  const config = autoProductCards4Config(base, ids, () => 0.37);

  assert.equal(config.autoMode, true);
  assert.equal(config.heading, "More Picks");
  assert.equal(config.columns, 1);
  assert.equal(validateProductCards4Draft(config), null);
  assert.equal(config.cards.length, PRODUCT_CARD_4_CARD_SLOTS);
  assert.equal(new Set(config.cards.map((card) => card.itemId)).size, 9);
  assert.equal(new Set(config.cards.map((card) => card.badgeText)).size, 9);
  for (const card of config.cards) {
    assert.ok(ids.includes(card.itemId));
    assert.equal(card.badgeEnabled, true);
    assert.ok(
      (PRODUCT_CARD_BADGE_PRESETS as readonly string[]).includes(card.badgeText)
    );
    assert.ok(
      (PRODUCT_CARD_BADGE_TONES as readonly string[]).includes(card.badgeTone)
    );
  }
});

test("the draft validator rejects impossible layouts", () => {
  const base = defaultProductCards4Config();
  assert.equal(validateProductCards4Draft(base), null);
  assert.match(
    validateProductCards4Draft({ ...base, heading: "   " }) ?? "",
    /heading is required/i
  );
  assert.match(
    validateProductCards4Draft({ ...base, cards: "nope" }) ?? "",
    /product list/i
  );
  assert.match(
    validateProductCards4Draft({ ...base, columns: 2 }) ?? "",
    /1 column/i
  );
  assert.match(
    validateProductCards4Draft({
      ...base,
      cards: Array.from({ length: 10 }, (_, i) => ({ itemId: `item-${i}` })),
    }) ?? "",
    /maximum 9 cards/i
  );
  assert.match(
    validateProductCards4Draft({
      ...base,
      cards: [{ itemId: "same" }, { itemId: "same" }],
    }) ?? "",
    /only be placed once/i
  );
});

test("equality is canonical, so re-saving unchanged data is not dirty", () => {
  const config = defaultProductCards4Config();
  const sameButNoisy = { ...config, heading: `  ${config.heading}  ` };
  assert.equal(productCards4ConfigsEqual(config, sameButNoisy), true);
  assert.equal(productCards4ConfigsEqual(config, { ...config, heading: "More" }), false);
  // Columns are hardcoded to 1, so a stray stored value is not a change.
  assert.equal(productCards4ConfigsEqual(config, { ...config, columns: 2 }), true);
});
