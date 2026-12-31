/**
 * The dashboard's reorderable cards.
 *
 * These ids — never the card titles or an array index — are what gets saved, so
 * renaming a card or adding a card in the middle of the default list can never
 * reorder anything that is already stored.
 *
 * `DASHBOARD_CARD_IDS` is both the default order and the whitelist the server
 * validates against: an order that mentions anything else is refused.
 */
import { isValidCardOrder, normalizeCardOrder } from "./card-order.ts";

export const DASHBOARD_CARD_IDS = [
  "total_balance",
  "total_income",
  "total_expenses",
  "savings",
  "balance_trend",
  "income_vs_expenses",
  "recent_transactions",
  "quick_actions",
] as const;

export type DashboardCardId = (typeof DASHBOARD_CARD_IDS)[number];

export const DEFAULT_DASHBOARD_CARD_ORDER: readonly DashboardCardId[] = DASHBOARD_CARD_IDS;

const CARD_ID_SET: ReadonlySet<string> = new Set(DASHBOARD_CARD_IDS);

export function isDashboardCardId(value: unknown): value is DashboardCardId {
  return typeof value === "string" && CARD_ID_SET.has(value);
}

/**
 * Turn whatever was stored into a usable order (see `card-order.ts`): unknown
 * and duplicate entries are dropped, missing cards are appended in the default
 * order, so the dashboard always renders exactly every card, exactly once.
 */
export function normalizeDashboardCardOrder(value: unknown): DashboardCardId[] {
  return normalizeCardOrder(value, DASHBOARD_CARD_IDS);
}

/** A save request is only accepted when it is exactly the full card set, once each. */
export function isValidDashboardCardOrder(value: unknown): value is DashboardCardId[] {
  return isValidCardOrder(value, DASHBOARD_CARD_IDS);
}
