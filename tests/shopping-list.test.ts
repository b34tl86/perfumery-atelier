import assert from "node:assert/strict";
import test from "node:test";
import { afterDelivery, IN_BATCH, inBatch, toBatch, applyChanges, dueOn, joinChanges, NOT_ORDERED, undoOf } from "../src/lib/shoppingList";

const order = { ordered: true, orderedOn: "2026-12-28", orderedG: 50, orderedFrom: "Shop" };

test("a change leaves every other field and row alone, and undo puts back only what it changed", () => {
  const list = applyChanges({}, { a: { planType: "material", planG: 20 }, b: { skipped: true } });
  const marked = applyChanges(list, { a: order });
  assert.equal(marked.a.planG, 20);
  assert.equal(marked.b, list.b);
  const back = undoOf(list, { a: order });
  assert.deepEqual(back, { a: NOT_ORDERED });
  // Another change made after the mark survives undoing the mark.
  assert.deepEqual(applyChanges(applyChanges(marked, { a: { planG: 30 } }), back).a, { ...list.a, planG: 30 });
});

test("changes waiting to be saved join field by field, the later winning", () => {
  assert.deepEqual(joinChanges({ a: { planG: 1, skipped: true } }, { a: { planG: 12 }, b: { removed: true } }), { a: { planG: 12, skipped: true }, b: { removed: true } });
});

test("the expected day is the order day plus the lead time of the supplier it was ordered from", () => {
  const shops = [{ name: "Other", pricePerG: 1, leadTimeDays: 30, preferred: true }, { name: "Shop", pricePerG: 1, leadTimeDays: 5 }];
  assert.equal(dueOn(order, shops), "2027-01-02");
  assert.equal(dueOn({ ...order, orderedFrom: "Gone" }, shops), null);
  assert.equal(dueOn({ ...order, orderedOn: null }, shops), null);
  assert.equal(dueOn(order, [{ name: "Shop", pricePerG: 1 }]), null);
});

test("a tag puts a material in the batch without typing grams, and Undo takes it out", () => {
  const list = applyChanges({}, { typed: { planType: "material", planG: 20 }, f: { planType: "formula", planG: 50 } });
  const tag = toBatch(list, ["typed", "low"]);
  assert.deepEqual(tag, { low: IN_BATCH }, "one picked with its own grams keeps them");
  const tagged = applyChanges(list, tag);
  assert.deepEqual(Object.keys(tagged).filter((id) => inBatch(tagged[id])), ["typed", "low"], "a formula in the plan is not a material in the batch");
  assert.equal(inBatch(undefined), false);
  assert.equal(inBatch(applyChanges(tagged, undoOf(list, tag)).low), false);
});

test("a tagged material that arrives short stays tagged, with no grams added to its need", () => {
  const line = applyChanges({}, { a: { ...IN_BATCH, ordered: true, orderedG: 100 } }).a;
  const left = applyChanges({ a: line }, { a: afterDelivery(line, { expectedG: 100, grams: 40, keepRest: true, supplier: null }) }).a;
  assert.deepEqual([left.orderedG, left.planG, inBatch(left)], [60, null, true]);
  const all = applyChanges({ a: line }, { a: afterDelivery(line, { expectedG: 100, grams: 100, keepRest: true, supplier: null }) }).a;
  assert.equal(inBatch(all), false, "bought, so out of the batch");
});
