// VENDORED COPY — mirror of infrastructure/redis/client.ts for Vercel
// deployment (the dashboard build is self-contained and cannot reach files
// outside products/restaurant-dashboard). Keep in sync with the upstream file.
import { Redis } from "@upstash/redis";

// Server-only, same rule as products/super-admin/lib/supabase/admin.ts: this
// module resolves secrets, so it must never reach a client bundle.
// Never read these from NEXT_PUBLIC_, never log them, never return them.
if (typeof window !== "undefined") {
  throw new Error("Redis client must never run in the browser");
}

/**
 * Redis credentials live ONLY in Supabase Vault (secret names
 * `upstash_redis_rest_url` / `upstash_redis_rest_token`). There is deliberately
 * no UPSTASH_* environment variable: the only env needed to bootstrap a read is
 * the service-role pair every app in this repo already has in its gitignored
 * local env file.
 */
type RedisCredentials = { url: string; token: string };

type GlobalWithRedis = typeof globalThis & {
  __brijMithasRedisCreds?: Promise<RedisCredentials | null>;
  __brijMithasRedis?: Redis;
};

async function fetchCredentials(): Promise<RedisCredentials | null> {
  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) return null;

  try {
    const res = await fetch(`${url}/rest/v1/rpc/redis_read_config`, {
      method: "POST",
      headers: {
        apikey: secretKey,
        authorization: `Bearer ${secretKey}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: "{}",
      cache: "no-store",
    });
    if (!res.ok) return null;

    const data: unknown = await res.json();
    const cfg =
      data && typeof data === "object" ? (data as Record<string, unknown>) : null;
    const restUrl = cfg?.url;
    const token = cfg?.token;
    if (typeof restUrl !== "string" || !restUrl) return null;
    if (typeof token !== "string" || !token) return null;
    return { url: restUrl, token };
  } catch {
    // A dead Supabase or a missing migration must degrade, not throw.
    return null;
  }
}

/**
 * Reads the credentials out of Vault once per process. A successful read is
 * cached; a missing/unreadable one is not, so adding the secret later does not
 * require an app restart.
 */
export async function loadRedisCredentials(): Promise<RedisCredentials | null> {
  const globals = globalThis as GlobalWithRedis;
  if (globals.__brijMithasRedisCreds) return globals.__brijMithasRedisCreds;

  const pending = fetchCredentials();
  globals.__brijMithasRedisCreds = pending;
  const creds = await pending;
  if (!creds) delete globals.__brijMithasRedisCreds;
  return creds;
}

/** True once both Redis secrets resolve out of Vault. */
export async function isRedisConfigured(): Promise<boolean> {
  return Boolean(await loadRedisCredentials());
}

/**
 * One client per process. Cached on globalThis so a dev hot reload - which
 * re-evaluates this module - does not spawn a fresh client every rebuild.
 */
export async function getRedis(): Promise<Redis> {
  const globals = globalThis as GlobalWithRedis;
  if (globals.__brijMithasRedis) return globals.__brijMithasRedis;

  const creds = await loadRedisCredentials();
  if (!creds) {
    // Message is deliberately opaque: it must never echo a URL or token.
    throw new Error("Redis credentials are not available in Supabase Vault.");
  }

  const client = new Redis({
    url: creds.url,
    token: creds.token,
    automaticDeserialization: false,
  });
  globals.__brijMithasRedis = client;
  return client;
}
