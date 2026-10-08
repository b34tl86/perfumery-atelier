import assert from "node:assert/strict";
import test from "node:test";
import { benchCounts, live, needsBuying, reorderList, toBuyList } from "../src/lib/benchCounts";
import { calculateMaterialShortfall } from "../src/lib/material-costing";

const gone = new Date("2026-10-01T00:00:00Z");
const mat = (id: string, over: Partial<{ owned: boolean; stockG: number; reorderG: number; pricePerG: number; note: string; deletedAt: Date | null }> = {}) => ({
  id,
  name: id,
  owned: true,
  stockG: 10,
  reorderG: 0,
  pricePerG: 2,
  note: "heart",
  deletedAt: null,
  ...over,
});

const materials = [
  mat("plenty", { stockG: 50, reorderG: 5, note: "top" }),
  mat("low", { stockG: 3, reorderG: 5, note: "base" }),
  mat("out", { stockG: 0, reorderG: 5 }),
  mat("out-no-threshold", { stockG: 0, reorderG: 0 }),
  mat("wish", { owned: false, stockG: 0 }),
  mat("deleted-owned", { stockG: 99, deletedAt: gone }),
  mat("deleted-wish", { owned: false, stockG: 0, deletedAt: gone }),
];
const formulas = [{ id: "f1", deletedAt: null }, { id: "f2", deletedAt: gone }, { id: "f3" }];
const accords = [{ id: "a1", deletedAt: null }, { id: "a2", deletedAt: gone }];

test("live() drops deleted records and keeps the rest in order", () => {
  assert.deepEqual(live(materials).map((m) => m.id), ["plenty", "low", "out", "out-no-threshold", "wish"]);
  assert.deepEqual(live(formulas).map((f) => f.id), ["f1", "f3"]);
});

test("counts never include deleted records", () => {
  const c = benchCounts(materials, accords, formulas);
  assert.equal(c.owned, 4);
  assert.equal(c.onHand, 2);
  assert.equal(c.wishlist, 1);
  assert.equal(c.low, 3);
  // low, out, wish. Not out-no-threshold: there is no quantity to order for it.
  assert.equal(c.toBuy, 3);
  assert.equal(c.formulas, 2);
  assert.equal(c.accords, 1);
  assert.deepEqual(c.notes, { top: 1, heart: 2, base: 1 });
  // 50·2 + 3·2 — the deleted material's 99 g is not on the shelf.
  assert.equal(c.stockValue, 106);
});

test("to buy means there is a quantity to order: never bought, or under its reorder level", () => {
  assert.equal(needsBuying(mat("a", { stockG: 6, reorderG: 5 })), false);
  // Exactly at the level: topping up to it would order nothing, so Shopping
  // has no line for it and the badge must not count it.
  assert.equal(needsBuying(mat("b", { stockG: 5, reorderG: 5 })), false);
  assert.equal(needsBuying(mat("b2", { stockG: 4.5, reorderG: 5 })), true);
  assert.equal(needsBuying(mat("c", { owned: false, stockG: 100, reorderG: 0 })), true);
});

test("the Shopping badge counts exactly the lines Shopping lists", () => {
  // The page lists a material when its shortfall is above zero and it is not deleted.
  const listed = (rows: typeof materials) =>
    live(rows).filter((i) => calculateMaterialShortfall({ requiredG: 0, stockG: i.stockG, reorderG: i.reorderG, owned: i.owned }) > 0);
  const more = [...materials, mat("at-level", { stockG: 10, reorderG: 10 }), mat("deleted-low", { stockG: 1, reorderG: 5, deletedAt: gone })];
  assert.equal(benchCounts(more, [], []).toBuy, listed(more).length);
  assert.deepEqual(toBuyList(more).map((m) => m.id), listed(more).map((m) => m.id));
});

test("the reorder list is owned, live, low — most urgent first", () => {
  assert.deepEqual(reorderList(materials).map((m) => m.id), ["out", "out-no-threshold", "low"]);
  const more = [mat("b-low", { stockG: 4, reorderG: 5 }), mat("a-low", { stockG: 1, reorderG: 5 }), mat("z-out", { stockG: 0 })];
  assert.deepEqual(reorderList(more).map((m) => m.id), ["z-out", "a-low", "b-low"]);
});

test("empty inputs give zeroes, not errors", () => {
  const c = benchCounts([], [], []);
  assert.deepEqual([c.owned, c.onHand, c.wishlist, c.low, c.toBuy, c.formulas, c.accords, c.stockValue], [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(reorderList([]), []);
});
