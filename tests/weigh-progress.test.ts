import assert from "node:assert/strict";
import test from "node:test";
import { gramsIn, makeProgress, parseProgress, restoreProgress, scaleUp } from "../src/lib/weighProgress";

const line = (key: string, targetG: number, dilution: number | null = 100) => ({ key, targetG, dilution });
const lines = [line("a-0", 10), line("b-1", 5, 10), line("c-2", 1)];

test("a weigh comes back from storage as it was left", () => {
  const saved = parseProgress(JSON.stringify(makeProgress(lines, 16, new Set(["a-0", "b-1"]), { "b-1": 5.2 }, { "c-2": 0.4 }, 1000)));
  assert.ok(saved);
  assert.equal(saved.batchSize, 16);
  assert.equal(gramsIn(saved).toFixed(3), "15.600", "10 as asked, 5.2 as typed, 0.4 waiting for a top-up");
  const r = restoreProgress(saved, lines);
  assert.deepEqual([...r.doneKeys], ["a-0", "b-1"]);
  assert.deepEqual(r.actual, { "b-1": 5.2 });
  assert.deepEqual(r.partial, { "c-2": 0.4 });
  assert.equal(r.lost, 0);
});

test("after an edit, a ticked line keeps the weight that went in and a changed one is reported", () => {
  const saved = makeProgress(lines, 16, new Set(["a-0", "b-1", "c-2"]), {}, {}, 1000);
  // a's target moved, b is now at another dilution, c was removed.
  const r = restoreProgress(saved, [line("a-0", 12), line("b-1", 5, 50)]);
  assert.deepEqual([...r.doneKeys], ["a-0"]);
  assert.deepEqual(r.actual, { "a-0": 10 }, "10 g is in the vessel, whatever the target says now");
  assert.equal(r.lost, 2);
});

test("scaling the batch up to match an overdose leaves the other weighed lines to top up", () => {
  // a (10 g) and b (5 g) are in; b went in at 6 g. c is still to come.
  const r = scaleUp("b-1", new Set(["a-0", "b-1"]), { "b-1": 6 }, {}, lines);
  assert.deepEqual([...r.doneKeys], ["b-1"], "only the overdosed line is right at the new size");
  assert.deepEqual(r.partial, { "a-0": 10 }, "10 g of a is in the vessel, not the new 12 g target");
  assert.deepEqual(r.actual, {});
});

test("anything else in storage is ignored", () => {
  for (const raw of [null, "", "{", "null", "[]", "{}", '{"batchSize":0,"savedAt":1,"done":{},"actual":{},"partial":{}}', '{"batchSize":5,"savedAt":1,"done":{"a":null},"actual":{},"partial":{}}', '{"batchSize":5,"savedAt":1,"done":{},"actual":{"a":"x"},"partial":{}}'])
    assert.equal(parseProgress(raw), null, String(raw));
});
