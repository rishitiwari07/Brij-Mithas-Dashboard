/**
 * Shared card-order helpers for screens whose cards can be reordered.
 *
 * Each screen owns the list of ids and the order they ship in; these functions
 * only answer two questions about a value that came from (or is going to) the
 * database:
 *
 *   * `normalizeCardOrder` — turn a saved order into something renderable. A
 *     stored order can be stale (a card was removed), partial (a card was added
 *     later) or broken (not an array, foreign ids, duplicates). Unknown and
 *     duplicate entries are dropped and every card the saved order is missing is
 *     appended in the default order, so a screen always renders each card
 *     exactly once.
 *   * `isValidCardOrder` — a write must be exactly the full card set, once each.
 */

export function normalizeCardOrder<T extends string>(
  value: unknown,
  defaults: readonly T[]
): T[] {
  const saved = Array.isArray(value) ? value : [];
  const order: T[] = [];

  for (const entry of saved) {
    if (typeof entry !== "string" || !defaults.includes(entry as T)) continue;
    if (order.includes(entry as T)) continue;
    order.push(entry as T);
  }

  for (const id of defaults) {
    if (!order.includes(id)) order.push(id);
  }

  return order;
}

export function isValidCardOrder<T extends string>(
  value: unknown,
  defaults: readonly T[]
): value is T[] {
  return (
    Array.isArray(value) &&
    value.length === defaults.length &&
    new Set(value).size === defaults.length &&
    value.every((entry) => typeof entry === "string" && defaults.includes(entry as T))
  );
}
