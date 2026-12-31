// Restaurant Dashboard — tenant-aware cache key architecture.
//
// Key shape:
//   restaurant:dashboard:<env>:v1:tenant:<restaurantId>:<resource>:<segments...>
//
// - env isolates dev/prod, v1 versions the schema (bump to orphan old keys)
// - restaurantId is ALWAYS the server-resolved tenant (never client input)
// - segments are sanitized ([a-zA-Z0-9._:-], capped)
// - no secrets/phones/tokens in keys

const ENV = process.env.NODE_ENV === "production" ? "prod" : "dev";

export function sanitizeSegment(value: unknown): string {
  const clean = String(value ?? "").replace(/[^a-zA-Z0-9._:-]/g, "_");
  return clean.slice(0, 128) || "_";
}

export function rdKey(restaurantId: string, resource: string, ...parts: Array<string | number | null | undefined>): string {
  return [
    "restaurant",
    "dashboard",
    ENV,
    "v1",
    "tenant",
    sanitizeSegment(restaurantId),
    sanitizeSegment(resource),
    ...parts.map((p) => sanitizeSegment(p)),
  ].join(":");
}

/** Generation key for a tenant+resource namespace (INCR to invalidate). */
export function tenantGenKey(restaurantId: string, resource: string): string {
  return rdKey(restaurantId, resource, "gen");
}

/** Stable, order-independent hash of filter values (24 hex chars). */
export function filterHash(filters: Record<string, unknown>): string {
  const canonical = Object.keys(filters)
    .sort()
    .map((k) => `${sanitizeSegment(k)}=${sanitizeSegment(filters[k])}`)
    .join("|");
  let h = 0;
  for (let i = 0; i < canonical.length; i++) {
    h = (h << 5) - h + canonical.charCodeAt(i);
    h |= 0;
  }
  return (h >>> 0).toString(16).padStart(8, "0") + "_" + canonical.length.toString(16);
}

export const RD_RESOURCES = {
  dashboard: "dashboard",
  orders: "orders",
  products: "products",
  categories: "categories",
  staff: "staff",
  analytics: "analytics",
  settings: "settings",
} as const;
export type RdResource = (typeof RD_RESOURCES)[keyof typeof RD_RESOURCES];
