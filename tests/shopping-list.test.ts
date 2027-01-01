import assert from "node:assert/strict";
import test from "node:test";
import { afterDelivery, batchNames, listedBesideBatch, toBatch, applyChanges, dueOn, joinChanges, NOT_ORDERED, undoOf } from "../src/lib/shoppingList";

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

test("a material joins a named batch once: one already in a batch stays where it is", () => {
  const list = applyChanges({}, { a: { batch: "January" }, c: { planType: "material", planG: 20 } });
  const { name, changes, already } = toBatch(list, ["a", "b", "c"], "  February   order ");
  assert.equal(name, "February order");
  assert.deepEqual([changes, already], [{ b: { batch: "February order" }, c: { batch: "February order" } }, ["a"]]);
  assert.deepEqual(batchNames(applyChanges(list, changes)), ["February order", "January"]);
  assert.deepEqual(applyChanges(applyChanges(list, changes), undoOf(list, changes)).c, list.c);
});

test("a material in a batch is off Restock and Wishlist, and on every other list", () => {
  const on = (batch: string | null) => ["restock", "wishlist", "both", "batch", "plan"].filter((s) => listedBesideBatch(s, batch));
  assert.deepEqual(on("January"), ["both", "batch", "plan"]);
  assert.deepEqual(on(null), ["restock", "wishlist", "both", "batch", "plan"]);
});

test("a name typed in other letters joins the batch that is there", () => {
  const list = applyChanges({}, { a: { batch: "January" } });
  assert.deepEqual(toBatch(list, ["b"], "january"), { name: "January", changes: { b: { batch: "January" } }, already: [] });
});

test("a material leaves its batch once received, and can be added again; short, it stays", () => {
  const line = applyChanges({}, { a: { ...order, orderedG: 100, batch: "January" } });
  const got = (grams: number, keepRest = true) => applyChanges(line, { a: afterDelivery(line.a, { expectedG: 100, grams, keepRest, supplier: null }) });
  assert.equal(got(40).a.batch, "January");
  assert.equal(got(40, false).a.batch, null);
  assert.equal(got(100).a.batch, null);
  assert.deepEqual(toBatch(got(100), ["a"], "February").already, []);
});
