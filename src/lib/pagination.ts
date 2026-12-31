/** Page size shared by every paginated list page in the dashboard. */
export const PAGE_SIZE = 50;

export interface Paged<T> {
  rows: T[];
  /** Matching rows across the WHOLE filtered dataset, not just this page. */
  total: number;
}

export function offsetFor(page: number, pageSize: number = PAGE_SIZE): number {
  return (Math.max(1, page) - 1) * pageSize;
}

export function totalPages(total: number, pageSize: number = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/** Out-of-range page → last page holding rows (never 0, so it cannot loop). */
export function clampPage(page: number, total: number, pageSize: number = PAGE_SIZE): number {
  return Math.min(Math.max(1, page), totalPages(total, pageSize));
}
