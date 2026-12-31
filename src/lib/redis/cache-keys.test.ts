// Restaurant Dashboard Redis cache-key tests (tenant isolation + stable filters).
import { test } from "node:test";
import assert from "node:assert/strict";
import { rdKey, tenantGenKey, filterHash, sanitizeSegment } from "./cache-keys.ts";

test("tenant-aware keys embed restaurant + resource + version", () => {
  const k = rdKey("r1", "products", "list", 1);
  assert.ok(k.startsWith("restaurant:dashboard:"));
  assert.ok(k.includes(":v1:tenant:r1:products:list:1"));
  assert.equal(tenantGenKey("r1", "products"), rdKey("r1", "products", "gen"));
});

test("different restaurants never collide on identical resources", () => {
  assert.notEqual(rdKey("rA", "products", "list"), rdKey("rB", "products", "list"));
});

test("different filters produce different keys; same filters stable", () => {
  const a = rdKey("r1", "products", filterHash({ search: "pizza", limit: 20, offset: 0 }));
  const b = rdKey("r1", "products", filterHash({ offset: 0, search: "pizza", limit: 20 }));
  const c = rdKey("r1", "products", filterHash({ search: "pizza", limit: 50, offset: 0 }));
  assert.equal(a, b, "filter ordering must not change key");
  assert.notEqual(a, c, "different filter values must differ");
});

test("sanitization removes injection/space chars", () => {
  assert.equal(sanitizeSegment("a b$c"), "a_b_c");
  assert.equal(sanitizeSegment("etc/../../x"), "etc_.._.._x");
  assert.equal(sanitizeSegment(""), "_");
  assert.ok(!rdKey("a b", "x", "y").includes(" "));
});
