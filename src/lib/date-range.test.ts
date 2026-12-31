import assert from "node:assert";
import { endOfDay, monthRange, startOfDay } from "./date-range.ts";

// A bare `YYYY-MM-DD` casts to midnight in PostgREST, so only an explicit
// time-of-day end bound keeps rows created later that day.
assert.equal(startOfDay("2026-10-16"), "2026-10-16T00:00:00");
assert.equal(endOfDay("2026-10-16"), "2026-10-16T23:59:59.999");

// Month ranges must never send an impossible date: Postgres rejects
// `2026-09-31` (error 22008) and the whole list request comes back empty.
assert.deepEqual(monthRange(2026, 9), {
  from: "2026-09-01T00:00:00",
  to: "2026-09-30T23:59:59.999",
});
assert.equal(monthRange(2026, 1).from, "2026-01-01T00:00:00", "month pads to two digits");
assert.equal(monthRange(2026, 10).to, "2026-10-31T23:59:59.999", "31-day month");
assert.equal(monthRange(2026, 4).to, "2026-04-30T23:59:59.999", "30-day month");
assert.equal(monthRange(2026, 2).to, "2026-02-28T23:59:59.999", "February, non-leap year");
assert.equal(monthRange(2028, 2).to, "2028-02-29T23:59:59.999", "February, leap year");
assert.equal(monthRange(2026, 12).to, "2026-12-31T23:59:59.999");

// Inclusive bounds: a delivery assigned at 23:59:59.5 today is inside Today,
// and one at 00:00:00 today is inside both Today's from and a Custom day.
const todayAt2359 = "2026-10-16T23:59:59.500";
const todayAt0000 = "2026-10-16T00:00:00.000";
const today = monthRange(2026, 10); // October covers the 16th
const day = { from: startOfDay("2026-10-16"), to: endOfDay("2026-10-16") };
for (const ts of [todayAt2359, todayAt0000]) {
  assert.ok(ts >= day.from && ts <= day.to, `${ts} is inside its day bounds`);
  assert.ok(ts >= today.from && ts <= today.to, `${ts} is inside its month bounds`);
}

console.log("date-range.test.ts: all assertions passed");
