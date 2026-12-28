import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import type { Ingredient } from "../src/db/schema";
import { analyseFormula, stockDraw } from "../src/lib/calc";
import { withAlcohol } from "../src/lib/stock";

const eth = { id: "eth", name: "Ethanol 96°", type: "solvent", owned: true, stockG: 500, pricePerG: 0.02 };

test("a batch's alcohol is drawn without a cost, so its oil's price stays the compound's", () => {
  const moves = withAlcohol([{ ingredientId: "rose", grams: 5, cost: 50 }], 34.8, [eth]);
  assert.deepEqual(moves, [{ ingredientId: "rose", grams: 5, cost: 50 }, { ingredientId: "eth", grams: 34.8 }]);
  assert.equal(moves.reduce((s, m) => s + (m.cost ?? 0), 0), 50);
});

test("alcohol already in the formula is added to, not skipped", () => {
  assert.deepEqual(withAlcohol([{ ingredientId: "eth", grams: 5, cost: 0.1 }], 30, [eth]), [{ ingredientId: "eth", grams: 35, cost: 0.1 }]);
});

test("no alcohol in the library, or none needed, changes nothing", () => {
  const moves = [{ ingredientId: "rose", grams: 5 }];
  assert.deepEqual(withAlcohol(moves, 30, []), moves);
  assert.deepEqual(withAlcohol(moves, 0, [eth]), moves);
});

test("a Production batch draws alcohol, and only a weighed batch's oil is left to bottle", () => {
  const actions = fs.readFileSync(path.join(__dirname, "..", "src", "app", "actions", "index.ts"), "utf8");
  const body = (name: string) => actions.split(`export async function ${name}(`)[1].split("export async function")[0];
  assert.match(body("saveBatch"), /computeBatchDraw\(formulaId, compoundG, appSettings\.alcoholPricePerG, Math\.max\(0, volumeMl \* density \* units - compoundG\)/);
  assert.ok(!body("saveBatch").includes("concentrateOnly"));
  assert.match(body("recordWeighBatch"), /computeBatchDraw\(data\.formulaId, data\.actualG, appSettings\.alcoholPricePerG\)/);
  assert.match(body("recordWeighBatch"), /toBottle = \{ concentrateOnly: true/);
  assert.equal(body("recordWeighBatch").match(/\.\.\.toBottle/g)?.length, 2, "on insert and on update");
});

test("the Production preview counts alcohol once, short rows first", () => {
  const material = { ...eth, stockG: 20 } as unknown as Ingredient;
  const rows = stockDraw(analyseFormula([], [], [], { concentration: 20 }), 8.7, { ingredient: material, grams: 34.8 });
  assert.deepEqual(rows.map((r) => [r.ingredient.id, r.needed, r.short]), [["eth", 34.8, true]]);
});
