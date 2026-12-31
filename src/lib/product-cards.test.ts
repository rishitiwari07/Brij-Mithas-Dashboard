/**
 * Product Cards 1 configuration rules.
 *
 * Run: node --test src/lib/product-cards.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  PRODUCT_CARD_AUTO_MODE_CARDS_PER_ROW,
  PRODUCT_CARD_AUTO_MODE_ROWS,
  PRODUCT_CARD_BADGE_PRESETS,
  PRODUCT_CARD_BADGE_TONES,
  PRODUCT_CARD_DEFAULT_CARDS_PER_ROW,
  PRODUCT_CARD_DEFAULT_HEADING,
  PRODUCT_CARD_DEFAULT_SUBTITLE,
  PRODUCT_CARD_MAX_CARDS_PER_ROW,
  PRODUCT_CARDS_SETTINGS_KEY,
  autoProductCardsConfig,
  defaultProductCardsConfig,
  normalizeProductCardsConfig,
  productCardsConfigsEqual,
  seedProductCardsConfig,
  validateProductCardsDraft,
} from "./product-cards.ts";

test("defaults match the section the customer app shows today", () => {
  const config = defaultProductCardsConfig();
  assert.equal(config.heading, PRODUCT_CARD_DEFAULT_HEADING);
  assert.equal(config.subtitle, PRODUCT_CARD_DEFAULT_SUBTITLE);
  assert.equal(config.subtitleEnabled, true);
  assert.equal(config.subtitleLines, 1);
  assert.equal(config.autoMode, false);
  assert.equal(config.rows.length, 2);
  assert.equal(PRODUCT_CARDS_SETTINGS_KEY, "home_product_cards_1");
});

test("normalization keeps a valid saved configuration", () => {
  const saved = {
    version: 1,
    heading: "  Best Sellers  ",
    subtitle: "Cooked to order",
    subtitleEnabled: true,
    subtitleLines: 2,
    subtitleWrap: false,
    autoMode: true,
    rows: [
      {
        cardsPerRow: 2,
        products: [
          {
            itemId: "item-1",
            badgeEnabled: true,
            badgeText: "Trending",
            badgeTone: "brand",
            visibility: { name: true, price: true, mrp: false, discount: true, rating: true, addToCart: false },
          },
        ],
      },
      { cardsPerRow: 4, products: [] },
    ],
  };

  const config = normalizeProductCardsConfig(saved);
  assert.equal(config.heading, "Best Sellers");
  assert.equal(config.subtitle, "Cooked to order");
  assert.equal(config.subtitleLines, 2);
  assert.equal(config.subtitleWrap, false);
  assert.equal(config.autoMode, true);
  assert.equal(config.rows.length, 2);
  assert.equal(config.rows[0].cardsPerRow, 2);
  assert.equal(config.rows[0].products[0].itemId, "item-1");
  assert.equal(config.rows[0].products[0].badgeTone, "brand");
  assert.equal(config.rows[0].products[0].visibility.mrp, false);
  assert.equal(config.rows[0].products[0].visibility.discount, true);
  assert.equal(config.rows[0].products[0].visibility.addToCart, false);
});

test("invalid stored values fall back instead of crashing the app", () => {
  const config = normalizeProductCardsConfig({
    heading: "",
    subtitleLines: 99,
    autoMode: "yes",
    rows: [
      { cardsPerRow: 0, products: [{ itemId: "" }, { itemId: "item-1" }] },
      { cardsPerRow: 99, products: [{ itemId: "item-1" }, { itemId: "item-2" }] },
      { cardsPerRow: 2, products: [] },
      { cardsPerRow: 2, products: [] },
      { cardsPerRow: 2, products: [] },
    ],
  });

  assert.equal(config.heading, PRODUCT_CARD_DEFAULT_HEADING); // never blank
  assert.equal(config.subtitleLines, 3); // clamped
  assert.equal(config.autoMode, false); // non-boolean falls back
  assert.equal(config.rows.length, 4); // capped
  assert.equal(config.rows[0].cardsPerRow, 1); // clamped up to the minimum
  assert.equal(config.rows[1].cardsPerRow, PRODUCT_CARD_MAX_CARDS_PER_ROW); // clamped down to 10
  assert.deepEqual(config.rows[0].products.map((p) => p.itemId), ["item-1"]);
  // item-1 is only placed once across the whole section.
  assert.deepEqual(config.rows[1].products.map((p) => p.itemId), ["item-2"]);
});

test("missing or non-object values use the default configuration", () => {
  assert.deepEqual(normalizeProductCardsConfig(null), defaultProductCardsConfig());
  assert.deepEqual(normalizeProductCardsConfig("nope"), defaultProductCardsConfig());
  assert.deepEqual(normalizeProductCardsConfig({}), defaultProductCardsConfig());
});

test("first-run seed uses real item ids split over two rows and never persists", () => {
  const config = seedProductCardsConfig([
    "a",
    "b",
    "c",
    "d",
    "e",
    "f",
    "g",
    "h",
    "a",
  ]);
  assert.equal(config.rows.length, 2);
  assert.deepEqual(config.rows[0].products.map((p) => p.itemId), ["a", "b", "c", "d"]);
  assert.deepEqual(config.rows[1].products.map((p) => p.itemId), ["e", "f", "g", "h"]);
  // "Cards per row" is the row's capacity, so the seed sizes each row to the
  // products it actually holds (never fewer), keeping Add Products usable.
  assert.equal(config.rows[0].cardsPerRow, 4);
  assert.equal(config.rows[1].cardsPerRow, 4);

  const empty = seedProductCardsConfig([]);
  assert.equal(empty.rows[0].products.length, 0);
  assert.equal(empty.rows[0].cardsPerRow, PRODUCT_CARD_DEFAULT_CARDS_PER_ROW);

  // A full 12-item catalog splits 6/6 and the rows widen to match.
  const wide = seedProductCardsConfig(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]);
  assert.deepEqual(
    wide.rows.map((row) => [row.products.length, row.cardsPerRow]),
    [
      [6, 6],
      [6, 6],
    ]
  );
});

test("auto mode builds two rows of six random cards with a different badge each", () => {
  const base = {
    ...defaultProductCardsConfig(),
    heading: "Chef Specials",
    subtitle: "Only today",
  };
  const ids = Array.from({ length: 24 }, (_, i) => `item-${i + 1}`);
  const config = autoProductCardsConfig(base, ids, () => 0.37);

  assert.equal(config.autoMode, true);
  // Copy the owner already wrote is never rewritten by auto mode.
  assert.equal(config.heading, "Chef Specials");
  assert.equal(config.subtitle, "Only today");
  // The generated section passes the same validator the server applies.
  assert.equal(validateProductCardsDraft(config), null);
  // A save/reload round-trip keeps the lock.
  assert.equal(normalizeProductCardsConfig(config).autoMode, true);

  assert.equal(config.rows.length, PRODUCT_CARD_AUTO_MODE_ROWS);
  assert.deepEqual(
    config.rows.map((row) => [row.products.length, row.cardsPerRow]),
    [
      [6, PRODUCT_CARD_AUTO_MODE_CARDS_PER_ROW],
      [6, PRODUCT_CARD_AUTO_MODE_CARDS_PER_ROW],
    ]
  );

  const cards = config.rows.flatMap((row) => row.products);
  assert.equal(new Set(cards.map((card) => card.itemId)).size, 12);
  // Twelve cards, twelve presets → no two cards share a badge.
  assert.equal(new Set(cards.map((card) => card.badgeText)).size, 12);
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
  const small = autoProductCardsConfig(
    defaultProductCardsConfig(),
    ["a", "b", "c"],
    () => 0.5
  );
  assert.deepEqual(
    small.rows.map((row) => row.products.length),
    [2, 1]
  );
  assert.deepEqual(
    small.rows.map((row) => row.cardsPerRow),
    [
      PRODUCT_CARD_AUTO_MODE_CARDS_PER_ROW,
      PRODUCT_CARD_AUTO_MODE_CARDS_PER_ROW,
    ]
  );

  const empty = autoProductCardsConfig(defaultProductCardsConfig(), []);
  assert.equal(empty.autoMode, true);
  assert.deepEqual(
    empty.rows.map((row) => row.products.length),
    [0, 0]
  );
});

test("the draft validator rejects impossible layouts", () => {
  const base = defaultProductCardsConfig();
  assert.equal(validateProductCardsDraft(base), null);
  assert.match(
    validateProductCardsDraft({ ...base, heading: "   " }) ?? "",
    /heading is required/i
  );
  assert.match(
    validateProductCardsDraft({ ...base, subtitleLines: 4 }) ?? "",
    /subtitle lines/i
  );
  assert.match(
    validateProductCardsDraft({ ...base, rows: [] }) ?? "",
    /at least one product row/i
  );
  assert.match(
    validateProductCardsDraft({
      ...base,
      rows: [{ cardsPerRow: 11, products: [] }],
    }) ?? "",
    /cards per row/i
  );
  // 10 cards per row is allowed (the maximum), 11 is not.
  assert.equal(
    validateProductCardsDraft({
      ...base,
      rows: [{ cardsPerRow: PRODUCT_CARD_MAX_CARDS_PER_ROW, products: [] }],
    }),
    null
  );
  assert.match(
    validateProductCardsDraft({
      ...base,
      rows: [
        {
          cardsPerRow: 2,
          products: [
            {
              itemId: "same",
              badgeEnabled: true,
              badgeText: "Bestseller",
              badgeTone: "dark",
              visibility: base.rows[0].products[0]?.visibility ?? {},
            },
          ],
        },
        {
          cardsPerRow: 2,
          products: [
            {
              itemId: "same",
              badgeEnabled: true,
              badgeText: "Bestseller",
              badgeTone: "dark",
              visibility: base.rows[0].products[0]?.visibility ?? {},
            },
          ],
        },
      ],
    }) ?? "",
    /only be placed once/i
  );
});

test("auto mode can generate a single row of up to 10 cards (Trending)", () => {
  const base = defaultProductCardsConfig();
  const ids = Array.from({ length: 20 }, (_, i) => `item-${i + 1}`);
  const config = autoProductCardsConfig(base, ids, () => 0.37, {
    rows: 1,
    cardsPerRow: 10,
  });

  assert.equal(config.rows.length, 1);
  assert.equal(config.rows[0].cardsPerRow, 10);
  assert.equal(config.rows[0].products.length, 10);
  // Ten cards, ten presets → no two cards share a badge.
  assert.equal(
    new Set(config.rows[0].products.map((card) => card.badgeText)).size,
    10
  );
  assert.equal(validateProductCardsDraft(config), null);

  // Fewer products degrade to a single row holding all of them.
  const small = autoProductCardsConfig(base, ["a", "b", "c"], () => 0.5, {
    rows: 1,
    cardsPerRow: 10,
  });
  assert.equal(small.rows.length, 1);
  assert.equal(small.rows[0].products.length, 3);
});

test("equality is canonical, so re-saving unchanged data is not dirty", () => {
  const config = defaultProductCardsConfig();
  const sameButNoisy = {
    ...config,
    heading: `  ${config.heading}  `,
    rows: config.rows.map((row) => ({ ...row, products: [...row.products] })),
  };
  assert.equal(productCardsConfigsEqual(config, sameButNoisy), true);

  const changed = { ...config, heading: "Trending Now" };
  assert.equal(productCardsConfigsEqual(config, changed), false);

  // Auto mode is part of the saved configuration, so toggling it is a change.
  assert.equal(productCardsConfigsEqual(config, { ...config, autoMode: true }), false);
});
