// Restaurant Dashboard — read-through cache engine (server-only).
//
// Reuses the same generation-token envelope pattern as the platform cache
// (`{ g, v }`), with:
//   - per-process single-flight (stampede protection for same-tenant bursts)
//   - corrupt payload detection → reload
//   - graceful fallback: any Redis error falls through to the loader (DB)
//   - no caching of null/undefined loader results (never cache "empty" as
//     success for a failed query)
//   - bounded in-process metrics (no keyspace scans)
import { getRdRedis } from "./client";
import { rdKey, tenantGenKey } from "./cache-keys";
import { RD_TTL } from "./cache-ttl";

interface Envelope<T> {
  g: string;
  v: T;
}

export interface RdEngineSnapshot {
  reads: number;
  hits: number;
  misses: number;
  corrupt: number;
  sharedFlight: number;
  writes: number;
  fallbacks: number;
  invalidations: number;
}

class RdCacheEngine {
  private inflight = new Map<string, Promise<unknown>>();
  private m: RdEngineSnapshot = {
    reads: 0,
    hits: 0,
    misses: 0,
    corrupt: 0,
    sharedFlight: 0,
    writes: 0,
    fallbacks: 0,
    invalidations: 0,
  };

  snapshot(): RdEngineSnapshot {
    return { ...this.m };
  }

  private async get<T>(params: {
    genKey: string;
    dataKey: string;
    ttl: number;
    load: () => Promise<T>;
  }): Promise<T> {
    const { genKey, dataKey, ttl, load } = params;
    const client = await getRdRedis();

    // Redis unavailable → direct DB path. Never cached, never fatal.
    if (!client) {
      this.m.fallbacks++;
      return load();
    }

    this.m.reads++;
    let generation = "";
    let raw: string | null = null;
    try {
      const res = await client.mget<(string | null)[]>([genKey, dataKey]);
      generation = res[0] ?? "";
      raw = res[1];
    } catch {
      this.m.fallbacks++;
      return load();
    }

    if (raw !== null) {
      try {
        const env = JSON.parse(raw) as Envelope<T>;
        if (env && typeof env === "object" && env.g === generation && "v" in env) {
          this.m.hits++;
          return env.v;
        }
        this.m.corrupt++;
      } catch {
        this.m.corrupt++;
      }
    }

    const pending = this.inflight.get(dataKey);
    if (pending) {
      this.m.sharedFlight++;
      return pending as Promise<T>;
    }

    this.m.misses++;
    const work = (async () => {
      try {
        const value = await load();
        if (value === null || value === undefined) return value;
        const genNow = (await client.get(genKey)) ?? "";
        await client.set(dataKey, JSON.stringify({ g: genNow, v: value } satisfies Envelope<T>), {
          ex: ttl,
        });
        this.m.writes++;
        return value;
      } catch {
        this.m.fallbacks++;
        throw new Error("loader failed");
      }
    })();

    this.inflight.set(dataKey, work);
    try {
      return await work;
    } finally {
      this.inflight.delete(dataKey);
    }
  }

  /**
   * Tenant-scoped read-through get. `resource` must be one of RD_RESOURCES.
   * Returns the loader result on any Redis failure.
   */
  cached<T>(params: {
    restaurantId: string;
    resource: string;
    ttl?: number;
    parts?: Array<string | number | null | undefined>;
    load: () => Promise<T>;
  }): Promise<T> {
    const { restaurantId, resource, ttl = RD_TTL.dashboardSummary, parts = [], load } = params;
    const dataKey = rdKey(restaurantId, resource, ...parts);
    const genKey = tenantGenKey(restaurantId, resource);
    return this.get<T>({ genKey, dataKey, ttl, load });
  }

  /** Generation bump: invalidate a tenant+resource namespace (after success). */
  async invalidate(restaurantId: string, resource: string): Promise<void> {
    const client = await getRdRedis();
    if (!client) return;
    try {
      await client.incr(tenantGenKey(restaurantId, resource));
      this.m.invalidations++;
    } catch {
      // Best effort; short TTLs remain the safety net.
    }
  }
}

const engine = new RdCacheEngine();
export default engine;
export const rdEngineMetrics = () => engine.snapshot();
