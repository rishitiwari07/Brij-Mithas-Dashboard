import assert from "node:assert";
import {
  DEFAULT_USER_APP_CARD_ORDER,
  USER_APP_CARD_IDS,
  isValidUserAppCardOrder,
  normalizeUserAppCardOrder,
} from "./user-app-cards.ts";

// First visit: the default order, untouched.
assert.deepEqual(normalizeUserAppCardOrder(null), [...DEFAULT_USER_APP_CARD_ORDER]);
assert.deepEqual(normalizeUserAppCardOrder({ nope: true }), [...DEFAULT_USER_APP_CARD_ORDER]);

// A complete saved order is kept verbatim.
const saved = ["home_banners", "promotional_banner", "section_1", "section_2", "section_4", "section_5", "section_6", "section_7", "delivery_charges", "taxes"];
assert.deepEqual(normalizeUserAppCardOrder(saved), saved);

// Foreign ids and duplicates are dropped; nothing is lost or doubled.
const cleaned = normalizeUserAppCardOrder(["section_1", "section_1", "retired", 7]);
assert.equal(cleaned.length, USER_APP_CARD_IDS.length);
assert.equal(new Set(cleaned).size, USER_APP_CARD_IDS.length);
assert.equal(cleaned[0], "section_1");

// Retired cards (previously shipped ids) are treated as foreign and dropped.
assert.deepEqual(
  normalizeUserAppCardOrder([
    ...saved,
    "cities",
    "home_headings",
    "home_tabs",
    "offer_cards",
    "product_cards_1",
    "product_cards_2",
    "product_cards_3",
    "product_cards_4",
  ]),
  saved
);

// A card added after the order was saved is appended, not dropped.
assert.deepEqual(normalizeUserAppCardOrder(["section_1"]).slice(0, 1), ["section_1"]);
assert.deepEqual(
  normalizeUserAppCardOrder(["section_1"]).slice(1),
  DEFAULT_USER_APP_CARD_ORDER.filter((id) => id !== "section_1")
);

// Writes must be the exact card set, once each.
assert.equal(isValidUserAppCardOrder(saved), true);
assert.equal(isValidUserAppCardOrder(saved.slice(0, -1)), false, "missing a card");
assert.equal(isValidUserAppCardOrder([...saved, "section_1"]), false, "duplicate");
assert.equal(isValidUserAppCardOrder(["section_1", "nope", "home_banners"]), false);
assert.equal(isValidUserAppCardOrder([...saved.slice(0, -1), "cities"]), false, "retired id");
assert.equal(isValidUserAppCardOrder([...saved.slice(0, -1), "home_tabs"]), false, "retired id");
assert.equal(isValidUserAppCardOrder([...saved.slice(0, -1), "offer_cards"]), false, "retired id");
assert.equal(isValidUserAppCardOrder([...saved.slice(0, -1), "product_cards_1"]), false, "retired id");
assert.equal(isValidUserAppCardOrder([...saved.slice(0, -1), "product_cards_4"]), false, "retired id");
assert.equal(isValidUserAppCardOrder(null), false);

console.log("user-app-cards.test.ts: all assertions passed");
