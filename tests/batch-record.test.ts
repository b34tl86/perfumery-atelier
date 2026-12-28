import assert from "node:assert/strict";
import { test } from "node:test";
import type { Accord, Ingredient } from "../src/db/schema";
import { BatchRecordShape, batchRecord } from "../src/lib/batchRecord";
import { costBatch } from "../src/lib/calc";

const m = (id: string, pricePerG: number, dilution = 100) => ({ id, name: id.toUpperCase(), pricePerG, dilution, note: "heart", family: "floral", impact: 1 }) as unknown as Ingredient;
const library = () => [m("a", 2), m("b", 4), m("free", 0)];
const accords = [{ id: "acc", name: "Acc", components: [{ kind: "ingredient", refId: "b", parts: 1, dilution: 50 }] }] as unknown as Accord[];
const formula = { name: "F", version: 3, components: [{ kind: "ingredient" as const, refId: "a", parts: 30 }, { kind: "accord" as const, refId: "acc", parts: 10 }] };
const base = { formula, accords, alcoholPricePerG: 0.1, rates: { USD: 3.67 } };
const size = { volumeMl: 50, concentration: 20, density: 0.87, packagingCost: 5, units: 2 };

test("a batch keeps its cost when a price or the formula changes", () => {
  const ingredients = library();
  const made = batchRecord({ ...base, ingredients });
  // 30 g at 2, then 10 g of a 50% dilution: 5 g at 4 and 5 g of alcohol at 0.1, over 40 g.
  assert.equal(made.costPerG, (60 + 20 + 0.5) / 40);
  const cost = () => costBatch({ costPerGCompound: made.costPerG }, { ...size, alcoholPricePerG: made.alcoholPricePerG }).totalCost;
  const before = cost();
  ingredients[0].pricePerG = 99;
  formula.components[0].parts = 1;
  assert.equal(cost(), before);
  formula.components[0].parts = 30;
});

test("the recipe is kept line by line, with the accord a material came through", () => {
  const { lines, version, name } = batchRecord({ ...base, ingredients: library() });
  assert.deepEqual([name, version], ["F", 3]);
  assert.deepEqual(lines, [
    { name: "A", via: [], pct: 75, dilution: 100, pricePerG: 2 },
    { name: "B", via: ["Acc"], pct: 25, dilution: 50, pricePerG: 4 },
  ]);
});

test("a weighed batch keeps what went on the scale, not what the formula asked for", () => {
  const made = batchRecord({ ...base, ingredients: library(), readings: [{ refId: "a", kind: "ingredient", actualG: 5 }, { refId: "free", kind: "ingredient", dilution: 100, actualG: 5 }] });
  assert.deepEqual(made.lines.map((l) => [l.name, l.pct]), [["A", 50], ["FREE", 50]]);
  assert.equal(made.costPerG, 1);
  assert.equal(made.unpriced, 1);
});

test("a record goes through delete and undo unchanged", () => {
  const made = batchRecord({ ...base, ingredients: library() });
  assert.deepEqual(BatchRecordShape.parse(JSON.parse(JSON.stringify(made))), made);
});
