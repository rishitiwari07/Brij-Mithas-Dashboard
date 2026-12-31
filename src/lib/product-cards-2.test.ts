/**
 * Product Cards 2 configuration rules.
 *
 * Run: node --test src/lib/product-cards-2.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  PRODUCT_CARD_BADGE_PRESETS,
  PRODUCT_CARD_BADGE_TONES,
} from "./product-cards.ts";
import {
  PRODUCT_CARD_2_CARD_SLOTS,
  PRODUCT_CARD_2_DEFAULT_COLUMNS,
  PRODUCT_CARD_2_DEFAULT_HEADING,
  PRODUCT_CARD_2_DEFAULT_SUBTITLE,
  PRODUCT_CARD_2_MAX_COLUMNS,
  PRODUCT_CARD_2_MIN_COLUMNS,
  PRODUCT_CARDS_2_SETTINGS_KEY,
  autoProductCards2Config,
  defaultProductCards2Config,
  normalizeProductCards2Config,
  productCards2ConfigsEqual,
  seedProductCards2Config,
  validateProductCards2Draft,
} from "./product-cards-2.ts";

test("defaults match the Explore Our Menu copy with a single column", () => {
  const config = defaultProductCards2Config();
  assert.equal(config.heading, PRODUCT_CARD_2_DEFAULT_HEADING);
  assert.equal(config.subtitle, PRODUCT_CARD_2_DEFAULT_SUBTITLE);
  assert.equal(config.subtitleEnabled, true);
  assert.equal(config.subtitleLines, 1);
  assert.equal(config.autoMode, false);
  assert.equal(config.columns, PRODUCT_CARD_2_DEFAULT_COLUMNS);
  assert.deepEqual(config.cards, []);
  assert.equal(PRODUCT_CARDS_2_SETTINGS_KEY, "home_product_cards_2");
});

test("normalization keeps a valid saved configuration", () => {
  const saved = {
    version: 1,
    heading: "  Chef Specials  ",
    subtitle: "Cooked to order",
    subtitleEnabled: true,
    subtitleLines: 2,
    subtitleWrap: false,
    autoMode: true,
    columns: 4,
    cards: [
      {
        itemId: "item-1",
        badgeEnabled: true,
        badgeText: "Trending",
        badgeTone: "brand",
        visibility: { name: true, price: true, mrp: false, discount: true, rating: true, addToCart: false },
      },
      { itemId: "item-2" },
    ],
  };

  const config = normalizeProductCards2Config(saved);
  assert.equal(config.heading, "Chef Specials");
  assert.equal(config.subtitle, "Cooked to order");
  assert.equal(config.subtitleLines, 2);
  assert.equal(config.subtitleWrap, false);
  assert.equal(config.autoMode, true);
  // The layout is hardcoded to a single column; stored values normalize to 1.
  assert.equal(config.columns, 1);
  assert.equal(config.cards.length, 2);
  assert.equal(config.cards[0].itemId, "item-1");
  assert.equal(config.cards[0].badgeTone, "brand");
  assert.equal(config.cards[0].visibility.mrp, false);
  assert.equal(config.cards[0].visibility.discount, true);
  assert.equal(config.cards[0].visibility.addToCart, false);
  assert.equal(config.cards[1].badgeText, "Bestseller");
  assert.equal(config.cards[1].badgeTone, "dark");
});

test("invalid stored values fall back instead of crashing the app", () => {
  const config = normalizeProductCards2Config({
    heading: "",
    subtitleLines: 99,
    autoMode: "yes",
    columns: 0,
    cards: [
      { itemId: "" },
      { itemId: "item-1" },
      { itemId: "item-1" },
      { itemId: "item-2" },
    ],
  });

  assert.equal(config.heading, PRODUCT_CARD_2_DEFAULT_HEADING); // never blank
  assert.equal(config.subtitleLines, 3); // clamped
  assert.equal(config.autoMode, false); // non-boolean falls back
  assert.equal(config.columns, PRODUCT_CARD_2_MIN_COLUMNS); // clamped up to 1
  // item-1 is only placed once.
  assert.deepEqual(config.cards.map((c) => c.itemId), ["item-1", "item-2"]);
});

test("missing or non-object values use the default configuration", () => {
  assert.deepEqual(normalizeProductCards2Config(null), defaultProductCards2Config());
  assert.deepEqual(normalizeProductCards2Config("nope"), defaultProductCards2Config());
  assert.deepEqual(normalizeProductCards2Config({}), defaultProductCards2Config());
});

test("card list is capped at 9 and columns always normalize to 1", () => {
  const ids = Array.from({ length: 20 }, (_, i) => `item-${i + 1}`);
  const config = normalizeProductCards2Config({
    columns: 99,
    cards: ids.map((itemId) => ({ itemId })),
  });
  assert.equal(config.columns, PRODUCT_CARD_2_MAX_COLUMNS);
  assert.equal(config.cards.length, PRODUCT_CARD_2_CARD_SLOTS);
  assert.equal(new Set(config.cards.map((c) => c.itemId)).size, 9);
});

test("first-run seed uses real item ids, capped at 9, and never persists", () => {
  const config = seedProductCards2Config([
    "a",
    "b",
    "c",
    "d",
    "e",
    "f",
    "g",
    "h",
    "i",
    "j",
    "a",
  ]);
  assert.deepEqual(
    config.cards.map((c) => c.itemId),
    ["a", "b", "c", "d", "e", "f", "g", "h", "i"]
  );
  assert.equal(config.columns, PRODUCT_CARD_2_DEFAULT_COLUMNS);
  assert.equal(config.autoMode, false);

  const empty = seedProductCards2Config([]);
  assert.equal(empty.cards.length, 0);
});

test("auto mode builds 9 random cards with a different badge each", () => {
  const base = {
    ...defaultProductCards2Config(),
    heading: "Chef Specials",
    subtitle: "Only today",
  };
  const ids = Array.from({ length: 24 }, (_, i) => `item-${i + 1}`);
  const config = autoProductCards2Config(base, ids, () => 0.37);

  assert.equal(config.autoMode, true);
  // Copy the owner already wrote is never rewritten by auto mode.
  assert.equal(config.heading, "Chef Specials");
  assert.equal(config.subtitle, "Only today");
  assert.equal(config.columns, 1);
  // The generated section passes the same validator the server applies.
  assert.equal(validateProductCards2Draft(config), null);
  // A save/reload round-trip keeps the lock.
  assert.equal(normalizeProductCards2Config(config).autoMode, true);

  assert.equal(config.cards.length, PRODUCT_CARD_2_CARD_SLOTS);
  const cards = config.cards;
  assert.equal(new Set(cards.map((card) => card.itemId)).size, 9);
  // Nine cards, nine presets → no two cards share a badge.
  assert.equal(new Set(cards.map((card) => card.badgeText)).size, 9);
  for (const card of cards) {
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

test("auto mode degrades gracefully when the menu is small or empty", () => {
  const small = autoProductCards2Config(
    defaultProductCards2Config(),
    ["a", "b", "c"],
    () => 0.5
  );
  assert.equal(small.cards.length, 3);
  // Every catalog item appears exactly once (order comes from the shuffle).
  assert.deepEqual(
    small.cards.map((card) => card.itemId).sort(),
    ["a", "b", "c"]
  );

  const empty = autoProductCards2Config(defaultProductCards2Config(), []);
  assert.equal(empty.autoMode, true);
  assert.equal(empty.cards.length, 0);
});

test("the draft validator rejects impossible layouts", () => {
  const base = defaultProductCards2Config();
  assert.equal(validateProductCards2Draft(base), null);
  assert.match(
    validateProductCards2Draft({ ...base, heading: "   " }) ?? "",
    /heading is required/i
  );
  assert.match(
    validateProductCards2Draft({ ...base, subtitleLines: 4 }) ?? "",
    /subtitle lines/i
  );
  assert.match(
    validateProductCards2Draft({ ...base, columns: 0 }) ?? "",
    /columns/i
  );
  assert.match(
    validateProductCards2Draft({ ...base, columns: 10 }) ?? "",
    /columns/i
  );
  assert.match(
    validateProductCards2Draft({ ...base, cards: "nope" }) ?? "",
    /product list/i
  );
  assert.match(
    validateProductCards2Draft({
      ...base,
      cards: Array.from({ length: 10 }, (_, i) => ({ itemId: `item-${i}` })),
    }) ?? "",
    /maximum 9 cards/i
  );
  assert.match(
    validateProductCards2Draft({
      ...base,
      cards: [{ itemId: "same" }, { itemId: "same" }],
    }) ?? "",
    /only be placed once/i
  );
  // 9 cards are allowed (the maximum), 10 is not.
  assert.equal(
    validateProductCards2Draft({
      ...base,
      cards: Array.from({ length: 9 }, (_, i) => ({ itemId: `item-${i}` })),
    }),
    null
  );
});

test("equality is canonical, so re-saving unchanged data is not dirty", () => {
  const config = defaultProductCards2Config();
  const sameButNoisy = {
    ...config,
    heading: `  ${config.heading}  `,
    cards: [...config.cards],
  };
  assert.equal(productCards2ConfigsEqual(config, sameButNoisy), true);

  const changed = { ...config, heading: "Trending Now" };
  assert.equal(productCards2ConfigsEqual(config, changed), false);

  // Auto mode is part of the saved configuration, so toggling it is a change.
  assert.equal(productCards2ConfigsEqual(config, { ...config, autoMode: true }), false);
  // Columns are hardcoded to 1, so a stray stored value is not a change.
  assert.equal(productCards2ConfigsEqual(config, { ...config, columns: 2 }), true);
});
