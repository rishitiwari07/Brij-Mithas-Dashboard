/**
 * The popup queue, as pure functions.
 *
 * One order can arrive twice (Realtime event + fallback poll, or a duplicate
 * INSERT), so enqueueing is idempotent by order id: the first entry wins and a
 * repeat never adds a second popup. Kept pure so the behaviour is unit-tested
 * without a browser.
 */
export interface QueuedOrder {
  id: string;
}

/** Append `order` unless an entry with the same id is already waiting. */
export function enqueueIncoming<T extends QueuedOrder>(list: T[], order: T): T[] {
  if (!order.id || list.some((o) => o.id === order.id)) return list;
  return [...list, order];
}

/** Drop one order (accepted, rejected, skipped or handled elsewhere). */
export function removeIncoming<T extends QueuedOrder>(list: T[], id: string): T[] {
  return list.filter((o) => o.id !== id);
}
