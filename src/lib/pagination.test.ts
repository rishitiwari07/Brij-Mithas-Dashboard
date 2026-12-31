import assert from "node:assert";
import { PAGE_SIZE, type Paged, clampPage, offsetFor, totalPages } from "./pagination.ts";

/* ── page math boundaries ── */
assert.equal(PAGE_SIZE, 50, "page size must stay 50");
assert.equal(totalPages(0), 1, "empty dataset still renders page 1");
assert.equal(totalPages(1), 1);
assert.equal(totalPages(50), 1, "exactly one full page");
assert.equal(totalPages(51), 2, "one row spills to page 2");
assert.equal(totalPages(120), 3);
assert.equal(offsetFor(1), 0);
assert.equal(offsetFor(3, 50), 100);
assert.equal(offsetFor(0, 50), 0, "page 0 never goes negative");
assert.equal(clampPage(9, 120, 50), 3);
assert.equal(clampPage(9, 0, 50), 1, "empty dataset snaps to page 1");
assert.equal(clampPage(2, 50, 50), 1, "single-page dataset snaps to page 1");
assert.equal(clampPage(1, 120, 50), 1, "in-range pages are untouched");

/* ── the server contract: rows + exact total of the WHOLE filtered dataset
      in one request (count: "exact" + range), which every list action now
      returns and every page uses for "Page X of Y" and Next-disabled. ── */
function serve<T>(
  dataset: T[],
  offset: number,
  limit: number = PAGE_SIZE,
  filter?: (t: T) => boolean
): Paged<T> {
  const matching = filter ? dataset.filter(filter) : dataset;
  return { rows: matching.slice(offset, offset + limit), total: matching.length };
}

interface Row { id: number; cat: string }
const dataset: Row[] = Array.from({ length: 120 }, (_, i) => ({
  id: i,
  cat: i % 2 === 0 ? "a" : "b",
}));

// Total is page-independent; rows per page never exceed the page size.
const p1 = serve(dataset, offsetFor(1));
const p3 = serve(dataset, offsetFor(3));
assert.equal(p1.total, 120);
assert.equal(p3.total, 120);
assert.equal(p1.rows.length, 50);
assert.equal(p3.rows.length, 20, "last page holds only the remainder");

// Walking every page yields the whole dataset with no duplicates and no gaps
// — the completeness guarantee an export-style iteration relies on.
const seen: number[] = [];
const pages = totalPages(p1.total);
assert.equal(pages, 3);
for (let page = 1; page <= pages; page++) {
  const res = serve(dataset, offsetFor(page));
  assert.equal(res.total, 120, "count stays stable while paging");
  assert.ok(res.rows.length <= PAGE_SIZE, "a page never exceeds the page size");
  seen.push(...res.rows.map((r) => r.id));
}
assert.equal(seen.length, 120, "page union covers the full dataset");
assert.equal(new Set(seen).size, 120, "no row appears on two pages");

// Filtered count reflects the filter, not the current page.
const filtered = serve(dataset, offsetFor(1), PAGE_SIZE, (r) => r.cat === "a");
assert.equal(filtered.total, 60);
assert.equal(filtered.rows.length, 50);

// Empty result: total 0, no rows, still exactly one (empty) page.
const none = serve(dataset, 0, PAGE_SIZE, () => false);
assert.equal(none.total, 0);
assert.equal(none.rows.length, 0);
assert.equal(totalPages(none.total), 1);

// Out-of-range page (rows deleted while paging): empty rows but a real total,
// and the clamp lands on the last page that still has rows.
const outOfRange = serve(dataset, offsetFor(9));
assert.equal(outOfRange.rows.length, 0);
assert.equal(outOfRange.total, 120);
assert.equal(clampPage(9, outOfRange.total), 3);
assert.equal(serve(dataset, offsetFor(clampPage(9, outOfRange.total))).rows.length, 20);

console.log("pagination.test.ts: all assertions passed");
