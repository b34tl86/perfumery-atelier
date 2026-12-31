import assert from "node:assert/strict";
import test from "node:test";
import { sortRows } from "../src/lib/sortRows";

const rows = [{ n: "b", v: 2 }, { n: "A10", v: null }, { n: "a9", v: 10 }];

test("rows sort by words or numbers, both ways, and leave the given list alone", () => {
  assert.deepEqual(sortRows(rows, (r) => r.n, false).map((r) => r.n), ["a9", "A10", "b"], "9 comes before 10, capitals do not matter");
  assert.deepEqual(sortRows(rows, (r) => r.n, true).map((r) => r.n), ["b", "A10", "a9"]);
  assert.equal(rows[0].n, "b");
});

test("a row without a value is last, whichever way it is sorted", () => {
  assert.deepEqual(sortRows(rows, (r) => r.v, false).map((r) => r.v), [2, 10, null]);
  assert.deepEqual(sortRows(rows, (r) => r.v, true).map((r) => r.v), [10, 2, null]);
});
