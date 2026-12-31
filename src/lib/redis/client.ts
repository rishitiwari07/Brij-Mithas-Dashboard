// Restaurant Dashboard — server-only Redis client wrapper.
//
// Uses the existing shared Upstash client (@infra/redis/client) whose
// credentials come from Supabase Vault via the service-role RPC. Nothing here
// ever touches the browser. Any failure surfaces as null → callers fall back
// to direct database reads (Redis is an optimization, never a dependency).
import { getRedis } from "@infra/redis/client";

/** Structural subset of the Upstash client we use (avoids cross-package types). */
export interface RdClientLike {
  get(key: string): Promise<string | null>;
  mget<T extends (string | null)[]>(keys: string[]): Promise<T>;
  set(key: string, value: string, opts?: { ex?: number }): Promise<unknown>;
  incr(key: string): Promise<number>;
}

let clientPromise: Promise<RdClientLike | null> | null = null;

export function getRdRedis(): Promise<RdClientLike | null> {
  if (!clientPromise) {
    clientPromise = (async () => {
      try {
        return (await getRedis()) as unknown as RdClientLike;
      } catch {
        return null;
      }
    })();
  }
  return clientPromise;
}

/** Quick reachability check without writes. */
export async function rdPing(): Promise<{ ok: boolean; latencyMs: number | null }> {
  const client = await getRdRedis();
  if (!client) return { ok: false, latencyMs: null };
  const start = performance.now();
  try {
    await client.get("restaurant:dashboard:ping");
    return { ok: true, latencyMs: Math.round(performance.now() - start) };
  } catch {
    return { ok: false, latencyMs: null };
  }
}
