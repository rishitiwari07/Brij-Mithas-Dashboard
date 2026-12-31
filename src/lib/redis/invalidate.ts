// Centralized invalidation for the Restaurant Dashboard (tenant-scoped).
// Call AFTER successful database commits only. Correctness rule: the database
// is authoritative; a missed invalidation only ever shortens a TTL.
import engine from "./cache-engine";
import type { RdResource } from "./cache-keys";

export async function invalidateTenantResource(restaurantId: string, resource: RdResource): Promise<void> {
  await engine.invalidate(restaurantId, resource);
}

export async function invalidateOrderState(restaurantId: string): Promise<void> {
  await Promise.all([
    engine.invalidate(restaurantId, "dashboard"),
    engine.invalidate(restaurantId, "orders"),
  ]);
}

export async function invalidateCatalog(restaurantId: string): Promise<void> {
  await Promise.all([
    engine.invalidate(restaurantId, "products"),
    engine.invalidate(restaurantId, "categories"),
  ]);
}
