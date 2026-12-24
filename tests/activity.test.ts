import assert from "node:assert/strict";
import test from "node:test";
import { bucketActivity, type ActivityEvent } from "../src/lib/activity";

const now = new Date(2026, 11, 24, 11, 30).getTime();
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).getTime();
const events: ActivityEvent[] = [
  [at(24, 0), "stock"], [at(24, 9, 5), "stock"], [at(24, 9, 59), "work"], [at(23, 23, 59), "formula"],
  [at(18, 0), "stock"], [at(17, 23, 59), "stock"], [new Date(2026, 10, 25).getTime(), "formula"], [new Date(2026, 10, 24, 23).getTime(), "formula"],
];

test("activity is counted in local hours, quarter days and days, and nothing outside the period", () => {
  const today = bucketActivity(events, "today", now);
  assert.equal(today.buckets.length, 24);
  assert.equal(today.total, 3);
  assert.deepEqual(today.buckets[9].counts, { stock: 1, formula: 0, work: 1 });
  assert.equal(today.nowIndex, 11);
  assert.equal(today.peak?.start, at(24, 9));

  const week = bucketActivity(events, "7d", now);
  assert.equal(week.buckets.length, 28);
  assert.equal(week.total, 5); // the 18th is in, one minute before it is not
  assert.equal(week.nowIndex, 25);

  const month = bucketActivity(events, "30d", now);
  assert.equal(month.buckets.length, 30);
  assert.equal(month.total, 7);
  assert.equal(month.nowIndex, 29);
  assert.equal(bucketActivity([], "30d", now).peak, null);
});
