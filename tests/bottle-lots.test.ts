import assert from "node:assert/strict";
import test from "node:test";
import type { Accord, Batch, BottleMove, Formula, Ingredient, InspiredOil, InspiredOilRun } from "../src/db/schema";
import { lotsFor, lotsOf, oilRunCost, perfumesOf } from "../src/lib/bottleLots";

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const made = { name: "Fougère", version: 1, costPerG: 2, alcoholPricePerG: 0.01, unpriced: 0, rates: {}, lines: [] };
const batch = (over: object = {}) =>
  ({ id: "b1", formulaId: "f1", code: "LOT-1", date: "2026-12-01", volumeMl: 50, concentration: 20, density: 1, packagingCost: 5, units: 10, deductions: [], made, doneOn: null, notes: null, ...over }) as unknown as Batch;
const formula = (over: object = {}) => ({ id: "f1", name: "Fougère", version: 1, parentId: null, components: [], deletedAt: null, ...over }) as unknown as Formula;
const oil = (over: object = {}) =>
  ({ id: "o1", name: "Elysium Type", internalName: null, formulaId: null, deletedAt: null, updatedAt: new Date(0), concentrateOnly: false, quantity: 100, price: 200, bottleCost: 3, boxCost: 1, laborCost: 1, overheadPercent: 10, ...over }) as unknown as InspiredOil;
const run = (over: object = {}) =>
  ({ id: "r1", inspiredOilId: "o1", code: "BTL-1", date: "2026-12-05", units: 2, volumeMl: 50, concentratePercent: 30, oilUsedMl: 30, alcoholUsedMl: 70, deductions: [], ...over }) as unknown as InspiredOilRun;
const move = (over: object = {}) => ({ id: "m", lotKind: "batch", lotId: "b1", reason: "order", units: 1, orderItemId: null, ...over }) as unknown as BottleMove;
const lots = (over: object = {}) =>
  lotsOf({ batches: [], runs: [], oils: [], formulas: [formula()], ingredients: [] as Ingredient[], accords: [] as Accord[], moves: [], settings: { alcoholPricePerG: 0.01, maturationDays: 14, macerationDays: 28 }, ...over });

test("a batch of 10 with 3 sold and 1 gifted has 6 left", () => {
  const [lot] = lots({ batches: [batch()], moves: [move({ units: 3 }), move({ units: 1, reason: "gift" }), move({ units: 5, lotKind: "oil_run" }), move({ units: 5, lotId: "b2" })] });
  assert.deepEqual([lot.made, lot.left], [10, 6]);
});

test("bottles sold before Atelier are known apart, by batch", () => {
  const [lot] = lots({ batches: [batch()], moves: [move({ units: 6, reason: "sold_before" }), move({ units: 1 }), move({ units: 2, reason: "sold_before", lotId: "b2" })] });
  assert.deepEqual([lot.left, lot.soldBefore], [3, 6]);
});

test("bottles with no record all count as left", () => {
  assert.equal(lots({ batches: [batch()] })[0].left, 10);
});

test("a batch's bottle costs what its own record says, and is ready when it has rested", () => {
  const [lot] = lots({ batches: [batch()] });
  near(lot.unitCostAed, 10 * 2 + 40 * 0.01 + 5);
  assert.deepEqual([lot.kind, lot.perfumeKind, lot.perfumeId, lot.name, lot.volumeMl, lot.readyOn], ["batch", "formula", "f1", "Fougère", 50, "2027-01-12"]);
  assert.equal(lots({ batches: [batch({ doneOn: "2026-12-20" })] })[0].readyOn, null, "marked done is ready");
  assert.equal(lots({ batches: [batch({ date: "soon" })] })[0].readyOn, null, "a date that cannot be read must not take the page down");
  assert.equal(lots({ batches: [batch({ made: { ...made, unpriced: 2 } })] })[0].unpriced, 2);
});

test("a weighed batch is not a lot, and its bottling run is, under the formula", () => {
  const found = lots({ batches: [batch({ concentration: 100 })], oils: [oil({ id: "batch-b1", concentrateOnly: true })], runs: [run({ inspiredOilId: "batch-b1" })] });
  assert.deepEqual(found.map((l) => [l.kind, l.id, l.perfumeKind, l.perfumeId, l.name]), [["oil_run", "r1", "formula", "f1", "Fougère"]]);
  assert.deepEqual(lots({ batches: [batch({ concentration: 100, notes: "Weighed on bench scale" })] }), [], "older than the mark");
});

test("an oil's run belongs to the oil, even after the oil is deleted", () => {
  const [lot] = lots({ oils: [oil({ deletedAt: new Date() })], runs: [run()] });
  assert.deepEqual([lot.perfumeKind, lot.perfumeId, lot.name, lot.made, lot.readyOn], ["oil", "o1", "Elysium Type", 2, null]);
});

test("an oil run costs its oil, alcohol, packaging and overhead", () => {
  const cost = oilRunCost(run(), oil(), 0.01, false);
  near(cost.unitCostAed, ((60 + 0.567) / 2 + 5) * 1.1);
  assert.equal(cost.unpriced, 0);
});

test("alcohol already in the draw is not added twice", () => {
  near(oilRunCost(run({ deductions: [{ ingredientId: "eth", grams: 56.7, cost: 0.567 }] }), oil(), 5, true).unitCostAed, ((60 + 0.567) / 2 + 5) * 1.1);
  const ethanol = { id: "eth", name: "Ethanol 96", type: "solvent", pricePerG: 0.01 } as unknown as Ingredient;
  const [lot] = lots({ oils: [oil()], ingredients: [ethanol], runs: [run({ deductions: [{ ingredientId: "eth", grams: 56.7, cost: 0.567 }] })], settings: { alcoholPricePerG: 5, maturationDays: 1, macerationDays: 1 } });
  near(lot.unitCostAed, ((60 + 0.567) / 2 + 5) * 1.1);
});

test("what an oil run cannot price is counted, not taken as free", () => {
  assert.equal(oilRunCost(run(), oil({ price: 0 }), 0.01, false).unpriced, 1, "the oil has no price");
  assert.ok(Number.isFinite(oilRunCost(run(), oil({ quantity: 0 }), 0.01, false).unitCostAed), "an oil with no amount");
  assert.equal(oilRunCost(run({ alcoholUsedMl: 68 }), oil(), 0.01, false).unpriced, 1, "2 ml of additives nobody recorded");
  assert.equal(oilRunCost(run({ alcoholUsedMl: 68, deductions: [{ ingredientId: "x", grams: 2, cost: 0 }] }), oil(), 0.01, false).unpriced, 1, "an additive without a price");
});

test("the same perfume and size comes first, and an empty lot is not offered", () => {
  const all = lots({ batches: [batch({ id: "small", volumeMl: 30 }), batch(), batch({ id: "gone", units: 1 })], moves: [move({ lotId: "gone" })] });
  const { matching, others } = lotsFor({ perfumeKind: "formula", perfumeId: "f1", volumeMl: 50 }, all);
  assert.deepEqual([matching.map((l) => l.id), others.map((l) => l.id)], [["b1"], ["small"]]);
});

test("a perfume is offered under the name its label prints, and a batch's own oil is not a second perfume", () => {
  const list = perfumesOf({ formulas: [formula(), formula({ id: "f2", name: "Old", deletedAt: new Date() }), formula({ id: "f3", name: "Rose", version: 2 })], oils: [oil(), oil({ id: "o2", name: "F oil", internalName: "Midnight", formulaId: "f1" }), oil({ id: "batch-b1", name: "Batch oil" })] });
  assert.deepEqual(list.map((p) => [p.kind, p.id, p.title, p.name]), [
    ["oil", "o1", "Elysium Type", "Elysium Type"],
    ["formula", "f1", "Midnight", "Fougère"],
    ["oil", "o2", "Midnight", "F oil"],
    ["formula", "f3", "Rose", "Rose v2"],
  ]);
});
