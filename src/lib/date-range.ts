/**
 * Inclusive day/month bounds for the list date filters.
 *
 * A bare `YYYY-MM-DD` casts to midnight in PostgREST, so an end bound that is
 * date-only silently drops every row created during that day. Month ends are
 * clamped to the real calendar so a filter never sends an impossible date like
 * `2026-09-31` (Postgres rejects it and the list comes back empty).
 */
export function startOfDay(date: string): string {
  return `${date}T00:00:00`;
}

export function endOfDay(date: string): string {
  return `${date}T23:59:59.999`;
}

/** Whole-month bounds; `month` is 1-based. */
export function monthRange(year: number, month: number): { from: string; to: string } {
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  // Day 0 of the next month = last day of `month`.
  const lastDay = new Date(year, month, 0).getDate();
  return {
    from: `${prefix}-01T00:00:00`,
    to: `${prefix}-${String(lastDay).padStart(2, "0")}T23:59:59.999`,
  };
}
