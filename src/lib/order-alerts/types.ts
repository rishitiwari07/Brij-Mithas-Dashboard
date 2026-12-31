/**
 * Order alerts — shared types.
 *
 * Kept dependency-free (no DOM, no React, no Supabase) so both the browser
 * engine and the `node --test` suites can import them.
 */

/** The exactly-two notification modes offered in Settings. */
export type OrderNotificationMode = "ring" | "ring_voice";

export const DEFAULT_ORDER_NOTIFICATION_MODE: OrderNotificationMode = "ring";

/** A notification mode coming from the database is coerced — unknown values fall back to the default. */
export function toOrderNotificationMode(value: unknown): OrderNotificationMode {
  return value === "ring_voice" ? "ring_voice" : DEFAULT_ORDER_NOTIFICATION_MODE;
}

/**
 * The slice of an `orders` row the alert engine needs. Deliberately narrower
 * than `components/orders/types.ts#Order` so the engine never depends on the
 * full row shape (and tests can build tiny fixtures).
 */
export interface OrderAlertOrder {
  id: string;
  order_code: string | null;
  status: string;
  source: string | null;
  items: Array<{ name?: unknown; quantity?: unknown }>;
  /**
   * numeric columns arrive as strings in Realtime WAL payloads and as numbers
   * through PostgREST — both are accepted; the engine coerces.
   */
  total: number | string | null;
  final_total: number | string | null;
  /**
   * Online orders are inserted before the payment is confirmed, so the engine
   * must not alert for them until `payment_status` becomes `paid`.
   */
  payment_method?: string | null;
  payment_status?: string | null;
}
