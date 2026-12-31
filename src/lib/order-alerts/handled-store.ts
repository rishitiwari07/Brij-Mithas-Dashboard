/**
 * Durable "already handled" memory for order alerts.
 *
 * The engine's seen-set only lives as long as the page; a reload forgot which
 * orders staff already accepted, rejected or skipped. This store keeps that
 * decision in localStorage so a popup is never replayed for the same order
 * after a reload, while an order that is still waiting (never handled) is
 * still allowed to alert again.
 *
 * It is deliberately small and fail-safe: storage can be disabled, full or
 * hold corrupted data, and the worst case must always be "alert again", never
 * "crash" and never "silence a pending order".
 */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const STORAGE_KEY = "order_alerts_handled";
/** Bounded, oldest evicted first: the store can never grow forever. */
const MAX_IDS = 200;

export interface HandledStore {
  has(id: string): boolean;
  mark(id: string): void;
  size(): number;
}

export function createHandledStore(storage: KeyValueStorage | null): HandledStore {
  let ids: string[] = [];
  if (storage) {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed)) {
        ids = parsed.filter((v): v is string => typeof v === "string").slice(-MAX_IDS);
      }
    } catch {
      ids = []; // corrupted storage is treated as empty, never fatal
    }
  }
  const set = new Set(ids);

  const persist = () => {
    if (!storage) return;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(ids));
    } catch {
      // Storage full/disabled: dedupe still works for this page load.
    }
  };

  return {
    has(id) {
      return !!id && set.has(id);
    },
    mark(id) {
      if (!id || set.has(id)) return;
      set.add(id);
      ids.push(id);
      while (ids.length > MAX_IDS) {
        const evicted = ids.shift();
        if (evicted !== undefined) set.delete(evicted);
      }
      persist();
    },
    size() {
      return ids.length;
    },
  };
}
