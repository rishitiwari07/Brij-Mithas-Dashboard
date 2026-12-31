import assert from "node:assert";
import {
  SEARCH_DEBOUNCE_MS,
  createRequestGuard,
  createSearchDebouncer,
} from "./list-fetch.ts";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// The shared debounce keeps the existing 300ms contract.
assert.equal(SEARCH_DEBOUNCE_MS, 300);

// Rapid keystrokes commit once, with the final value, and not before the window.
{
  const commits: string[] = [];
  const debounced = createSearchDebouncer((value) => commits.push(value), 30);
  debounced("p");
  debounced("pi");
  debounced("piz");
  debounced("piza");
  assert.equal(commits.length, 0, "no fetch before the debounce window closes");
  await sleep(60);
  assert.deepEqual(commits, ["piza"], "one commit carrying only the latest value");
  debounced.cancel();
}

// A keystroke inside the window resets it — typing "piza" must fire once, not four.
{
  let fired = 0;
  const debounced = createSearchDebouncer(() => { fired += 1; }, 30);
  debounced("a");
  await sleep(20);
  debounced("ab");
  await sleep(20);
  assert.equal(fired, 0, "window restarts on each keystroke");
  await sleep(30);
  assert.equal(fired, 1, "exactly one commit for a burst of keystrokes");
  debounced.cancel();
}

// cancel() drops a pending commit (unmount cleanup).
{
  let fired = false;
  const debounced = createSearchDebouncer(() => { fired = true; }, 15);
  debounced("x");
  debounced.cancel();
  await sleep(40);
  assert.equal(fired, false, "cancel prevents the pending commit");
}

// Sequential commits keep working after a cancel or a completed window.
{
  const commits: string[] = [];
  const debounced = createSearchDebouncer((v) => commits.push(v), 10);
  debounced("first");
  await sleep(30);
  debounced.cancel();
  debounced("second");
  await sleep(30);
  assert.deepEqual(commits, ["first", "second"]);
  debounced.cancel();
}

/* ── stale-response protection ── */

// Two overlapping fetches where the OLDER one resolves last: only the newer
// may apply, otherwise a slow page-1 response would overwrite page-2 rows.
{
  const guard = createRequestGuard();
  const applied: string[] = [];
  async function fetchList(label: string, delayMs: number) {
    const seq = guard.begin();
    await sleep(delayMs);
    if (guard.isCurrent(seq)) applied.push(label);
  }
  await Promise.all([fetchList("stale-page-1", 50), fetchList("fresh-page-2", 5)]);
  assert.deepEqual(applied, ["fresh-page-2"], "stale response is dropped");
}

// begin() invalidates every earlier request — the guard is a chain, not a flag.
{
  const guard = createRequestGuard();
  const a = guard.begin();
  const b = guard.begin();
  assert.equal(guard.isCurrent(a), false, "older request is no longer current");
  assert.equal(guard.isCurrent(b), true);
  const c = guard.begin();
  assert.equal(guard.isCurrent(b), false);
  assert.equal(guard.isCurrent(c), true);
}

console.log("list-fetch.test.ts: all assertions passed");
