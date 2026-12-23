import assert from "node:assert/strict";
import test from "node:test";
import { benchCounts, isBelowLevel, isLowStock, live, needsBuying, reorderList, restockCost, toBuyList } from "../src/lib/benchCounts";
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
  // low, out. Not out-no-threshold: there is no quantity to order for it. Not wish: counted apart.
  assert.equal(c.toBuy, 2);
  assert.equal(c.formulas, 2);
  assert.equal(c.accords, 1);
  assert.deepEqual(c.notes, { top: 1, heart: 2, base: 1 });
  // 50·2 + 3·2 — the deleted material's 99 g is not on the shelf.
  assert.equal(c.stockValue, 106);
});

test("to buy means owned and under its reorder level, so there is a quantity to order", () => {
  assert.equal(needsBuying(mat("a", { stockG: 6, reorderG: 5 })), false);
  // Exactly at the level: topping up to it would order nothing, so Shopping
  // has no line for it and the badge must not count it.
  assert.equal(needsBuying(mat("b", { stockG: 5, reorderG: 5 })), false);
  assert.equal(needsBuying(mat("b2", { stockG: 4.5, reorderG: 5 })), true);
  assert.equal(needsBuying(mat("c", { owned: false, stockG: 0, reorderG: 5 })), false, "a wishlist material is not a restock");
});

test("the Shopping badge counts exactly the lines Shopping lists", () => {
  // The page opens on owned, undeleted materials with a shortfall above zero.
  const listed = (rows: typeof materials) =>
    live(rows).filter((i) => i.owned && calculateMaterialShortfall({ requiredG: 0, stockG: i.stockG, reorderG: i.reorderG, owned: i.owned }) > 0);
  const more = [...materials, mat("at-level", { stockG: 10, reorderG: 10 }), mat("deleted-low", { stockG: 1, reorderG: 5, deletedAt: gone })];
  assert.equal(benchCounts(more, [], []).toBuy, listed(more).length);
  assert.deepEqual(toBuyList(more).map((m) => m.id), listed(more).map((m) => m.id));
});

test("the restock cost is full packs from the preferred supplier, and says how many lines have no price", () => {
  const offer = (over: object) => ({ name: "S", pricePerG: 1, packSizeG: 10, preferred: false, ...over });
  const rows = [
    // 2 g short: one 10 g pack at the preferred 3/g, not the first offer.
    { ...mat("packed", { stockG: 3, reorderG: 5 }), suppliers: [offer({}), offer({ name: "P", pricePerG: 3, preferred: true })] },
    // No supplier: exactly 4 g at the material's own 2/g.
    { ...mat("loose", { stockG: 1, reorderG: 5 }), suppliers: [] },
    { ...mat("no-price", { stockG: 0, reorderG: 5, pricePerG: 0 }), suppliers: [] },
    { ...mat("wish", { owned: false, stockG: 0, reorderG: 5 }), suppliers: [offer({})] },
    { ...mat("plenty", { stockG: 50, reorderG: 5 }), suppliers: [] },
  ];
  assert.deepEqual(restockCost(rows), { cost: 38, unpriced: 1 });
});

test("low means below the reorder level, not at it; out of stock is always low", () => {
  assert.equal(isLowStock(mat("above", { stockG: 11, reorderG: 10 })), false);
  // Exactly at the level: topping up to it would order nothing, so it is not low.
  assert.equal(isLowStock(mat("at", { stockG: 10, reorderG: 10 })), false);
  assert.equal(isLowStock(mat("below", { stockG: 9.5, reorderG: 10 })), true);
  assert.equal(isLowStock(mat("out", { stockG: 0, reorderG: 10 })), true);
  // Nothing left and no level set: still out of stock, so still low.
  assert.equal(isLowStock(mat("out-no-level", { stockG: 0, reorderG: 0 })), true);
  assert.equal(isLowStock(mat("no-level", { stockG: 5, reorderG: 0 })), false);
  assert.equal(isLowStock(mat("wish", { owned: false, stockG: 0, reorderG: 10 })), false);
  assert.equal(isBelowLevel({ stockG: 10, reorderG: 10 }), false);
  assert.equal(isBelowLevel({ stockG: 0, reorderG: 0 }), true);
});

test("a material at its level is in neither the low count nor the reorder list", () => {
  const rows = [...materials, mat("at-level", { stockG: 10, reorderG: 10 })];
  assert.equal(benchCounts(rows, [], []).low, benchCounts(materials, [], []).low);
  assert.ok(!reorderList(rows).some((m) => m.id === "at-level"));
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
