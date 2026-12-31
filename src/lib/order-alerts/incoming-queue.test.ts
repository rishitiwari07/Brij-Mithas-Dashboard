import assert from "node:assert";
import { test } from "node:test";
import { enqueueIncoming, removeIncoming } from "./incoming-queue.ts";

interface Entry {
  id: string;
  code?: string;
}

test("a new order is appended to the popup queue", () => {
  const list = enqueueIncoming<Entry>([{ id: "a" }], { id: "b" });
  assert.deepEqual(list.map((o) => o.id), ["a", "b"]);
});

test("the same order arriving twice (Realtime + poll) queues only once", () => {
  const first = enqueueIncoming<Entry>([], { id: "a", code: "1" });
  const second = enqueueIncoming<Entry>(first, { id: "a", code: "1" });
  assert.equal(second, first, "duplicate returns the same list");
  assert.equal(second.length, 1);
});

test("an order without an id is never queued", () => {
  const list = enqueueIncoming<Entry>([], { id: "" });
  assert.equal(list.length, 0);
});

test("removing one order keeps the rest in arrival order", () => {
  const list = removeIncoming<Entry>([{ id: "a" }, { id: "b" }, { id: "c" }], "b");
  assert.deepEqual(list.map((o) => o.id), ["a", "c"]);
});

test("removing an unknown id is a no-op", () => {
  const list: Entry[] = [{ id: "a" }];
  assert.deepEqual(removeIncoming(list, "zzz"), list);
});
