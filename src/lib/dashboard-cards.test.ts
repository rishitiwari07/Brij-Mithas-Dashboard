import assert from "node:assert";
import {
  DASHBOARD_CARD_IDS,
  DEFAULT_DASHBOARD_CARD_ORDER,
  isValidDashboardCardOrder,
  normalizeDashboardCardOrder,
} from "./dashboard-cards.ts";

// Nothing saved yet (first visit): the default order, untouched.
assert.deepEqual(normalizeDashboardCardOrder(null), [...DEFAULT_DASHBOARD_CARD_ORDER]);
assert.deepEqual(normalizeDashboardCardOrder(undefined), [...DEFAULT_DASHBOARD_CARD_ORDER]);
assert.deepEqual(normalizeDashboardCardOrder({ not: "an array" }), [
  ...DEFAULT_DASHBOARD_CARD_ORDER,
]);

// A complete saved order is kept verbatim.
const saved = [
  "quick_actions",
  "total_balance",
  "recent_transactions",
  "income_vs_expenses",
  "savings",
  "balance_trend",
  "total_expenses",
  "total_income",
];
assert.deepEqual(normalizeDashboardCardOrder(saved), saved);

// Duplicates and foreign ids are dropped; the card set is never duplicated.
const messy = ["savings", "savings", "not_a_card", 42, null, "savings"];
const cleaned = normalizeDashboardCardOrder(messy);
assert.equal(cleaned.length, DASHBOARD_CARD_IDS.length, "every card appears once");
assert.equal(new Set(cleaned).size, DASHBOARD_CARD_IDS.length, "no duplicates");
assert.deepEqual(cleaned.slice(0, 1), ["savings"], "known ids keep their saved position");

// A card added after the order was saved is appended, not dropped.
const stale = ["quick_actions", "total_balance"];
const withNewCards = normalizeDashboardCardOrder(stale);
assert.deepEqual(withNewCards.slice(0, 2), stale);
assert.deepEqual(
  withNewCards.slice(2),
  DEFAULT_DASHBOARD_CARD_ORDER.filter((id) => !stale.includes(id)),
  "unknown-to-the-saved-order cards follow in default order"
);

// A card removed from the product drops out of the stored order.
const removed = [...saved, "retired_card"];
assert.deepEqual(normalizeDashboardCardOrder(removed), saved);

// Writes must be the exact card set, once each.
assert.equal(isValidDashboardCardOrder(saved), true);
assert.equal(isValidDashboardCardOrder([...DEFAULT_DASHBOARD_CARD_ORDER]), true);
assert.equal(isValidDashboardCardOrder(saved.slice(0, -1)), false, "missing a card");
assert.equal(isValidDashboardCardOrder([...saved, "total_balance"]), false, "duplicate");
assert.equal(isValidDashboardCardOrder([...saved.slice(0, -1), "retired_card"]), false, "unknown id");
assert.equal(isValidDashboardCardOrder("total_balance"), false);
assert.equal(isValidDashboardCardOrder(null), false);

console.log("dashboard-cards.test.ts: all assertions passed");
