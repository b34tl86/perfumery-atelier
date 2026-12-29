import assert from "node:assert/strict";
import test from "node:test";
import { batchReminders } from "../src/lib/batchReady";

const rest = { maturationDays: 14, macerationDays: 28 };
const lot = (id: string, date: string, more: object = {}) => ({ id, formulaId: "f", code: id, date, doneOn: null, made: null, ...more });
const names = new Map([["f", "Rose"]]);

test("a batch is mentioned from a week before it is ready until it is marked done", () => {
  // 1 December + 42 days is 12 January.
  const at = (today: string, more = {}) => batchReminders([lot("a", "2026-12-01", more)], names, rest, today);
  assert.deepEqual(at("2027-01-04"), []);
  assert.deepEqual(at("2027-01-05"), [{ id: "a", code: "a", name: "Rose", ready: "2027-01-12", days: 7 }]);
  assert.equal(at("2027-01-12")[0].days, 0);
  assert.equal(at("2027-03-01")[0].days, -48, "it stays until somebody acts");
  assert.deepEqual(at("2027-01-12", { doneOn: "2027-01-12" }), []);
});

test("the longest waiting comes first, and a deleted formula or a bad date breaks nothing", () => {
  const found = batchReminders(
    [lot("new", "2026-12-01"), lot("old", "2026-11-01"), lot("gone", "2026-11-15", { formulaId: "x", made: { name: "Iris" } }), lot("lost", "2026-11-20", { formulaId: "x" }), lot("bad", "")],
    names, rest, "2027-01-12",
  );
  assert.deepEqual(found.map((b) => [b.id, b.name]), [["old", "Rose"], ["gone", "Iris"], ["lost", "Deleted formula"], ["new", "Rose"]]);
});
