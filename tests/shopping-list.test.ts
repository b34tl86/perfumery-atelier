import assert from "node:assert/strict";
import test from "node:test";
import { applyChanges, dueOn, joinChanges, NOT_ORDERED, undoOf } from "../src/lib/shoppingList";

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
