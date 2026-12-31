import assert from "node:assert";
import { test } from "node:test";
import { createHandledStore, type KeyValueStorage } from "./handled-store.ts";

function memoryStorage(initial?: string): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set("order_alerts_handled", initial);
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

test("an order is remembered once handled", () => {
  const store = createHandledStore(memoryStorage());
  assert.equal(store.has("order-1"), false);
  store.mark("order-1");
  assert.equal(store.has("order-1"), true);
  assert.equal(store.has("order-2"), false);
});

test("handled ids survive a reload (same storage, new store)", () => {
  const storage = memoryStorage();
  createHandledStore(storage).mark("order-1");
  const afterReload = createHandledStore(storage);
  assert.equal(afterReload.has("order-1"), true);
});

test("the store is bounded: the oldest id is evicted first", () => {
  const storage = memoryStorage();
  const store = createHandledStore(storage);
  for (let i = 0; i < 205; i++) store.mark(`order-${i}`);
  assert.equal(store.size(), 200);
  assert.equal(store.has("order-0"), false, "oldest evicted");
  assert.equal(store.has("order-204"), true, "newest kept");
});

test("corrupted storage counts as empty instead of throwing", () => {
  const store = createHandledStore(memoryStorage("{not json"));
  assert.equal(store.size(), 0);
  store.mark("order-1");
  assert.equal(store.has("order-1"), true);
});

test("storage being unavailable never breaks the store", () => {
  const store = createHandledStore(null);
  store.mark("order-1");
  assert.equal(store.has("order-1"), true);

  const throwing: KeyValueStorage = {
    getItem: () => {
      throw new Error("denied");
    },
    setItem: () => {
      throw new Error("denied");
    },
  };
  const failing = createHandledStore(throwing);
  failing.mark("order-2");
  assert.equal(failing.has("order-2"), true);
});

test("an empty id is never stored", () => {
  const store = createHandledStore(memoryStorage());
  store.mark("");
  assert.equal(store.size(), 0);
  assert.equal(store.has(""), false);
});
