import assert from "node:assert/strict";
import test from "node:test";
import { benchCounts, live, needsBuying, reorderList } from "../src/lib/benchCounts";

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
  assert.equal(c.toBuy, 4);
  assert.equal(c.formulas, 2);
  assert.equal(c.accords, 1);
  assert.deepEqual(c.notes, { top: 1, heart: 2, base: 1 });
  // 50·2 + 3·2 — the deleted material's 99 g is not on the shelf.
  assert.equal(c.stockValue, 106);
});

test("to buy means never bought, or at or under its reorder level", () => {
  assert.equal(needsBuying(mat("a", { stockG: 6, reorderG: 5 })), false);
  assert.equal(needsBuying(mat("b", { stockG: 5, reorderG: 5 })), true);
  assert.equal(needsBuying(mat("c", { owned: false, stockG: 100, reorderG: 0 })), true);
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
