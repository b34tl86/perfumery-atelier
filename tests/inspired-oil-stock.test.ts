import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { canBottle, computeOilBottlingDraw, findAlcoholIngredient, oilRunProblem, oilSizesProblem, remainingOilMl } from "../src/lib/inspiredOilStock";

const ING = [
  { id: "fix", name: "Fixateur 505", type: "aroma-chemical", owned: true, stockG: 10, pricePerG: 8 },
  { id: "amb", name: "Ambrocenide", type: "aroma-chemical", owned: true, stockG: 1, pricePerG: 2 },
  { id: "eth", name: "Perfumers Alcohol (Ethanol 96)", type: "solvent", owned: true, stockG: 500, pricePerG: 0.02 },
  { id: "wish", name: "Ethanol Wish", type: "solvent", owned: false, stockG: 999, pricePerG: 0.02 },
];

test("remainingOilMl keeps purchased quantity untouched and clamps at zero", () => {
  assert.equal(remainingOilMl({ quantity: 100, usedQuantity: 0 }), 100);
  assert.equal(remainingOilMl({ quantity: 100, usedQuantity: 35.5 }), 64.5);
  assert.equal(remainingOilMl({ quantity: 100, usedQuantity: 120 }), 0);
  assert.equal(remainingOilMl({ quantity: 100 }), 100);
});

test("the alcohol is an owned solvent named as ethanol, never a guess", () => {
  const m = (id: string, name: string, over = {}) => ({ id, name, type: "solvent", owned: true, stockG: 100, pricePerG: 0.02, ...over });
  assert.equal(findAlcoholIngredient([m("a", "Ethanol 96°"), m("b", "Perfumer's Alcohol", { stockG: 500 })])?.id, "b", "most stock wins");
  for (const other of [
    m("dpg", "Dipropylene Glycol - DPG"),
    m("pea", "Phenyl Ethyl Alcohol (PEA)"),
    m("tinc", "Vanilla 10% in ethanol", { type: "aroma-chemical" }),
    m("wish", "Ethanol", { owned: false }),
    m("gone", "Ethanol", { deletedAt: new Date() }),
  ]) assert.equal(findAlcoholIngredient([other]), null, other.id);
});

/** Two 100 ml bottles at 30% oil with two additives at 1%, from an oil with 50 ml left. */
const run = (over = {}) =>
  computeOilBottlingDraw({
    oil: { quantity: 100, usedQuantity: 50 },
    units: 2,
    volumeMl: 100,
    concentratePercent: 30,
    additives: [
      { ingredientId: "fix", percentage: 1 },
      { ingredientId: "amb", percentage: 1 },
    ],
    ingredients: ING,
    ...over,
  });

test("a run draws its oil, additives and alcohol, and flags what is short", () => {
  const res = run();
  assert.equal(res.oilAvailableMl, 50);
  assert.equal(res.oilUsedMl, 60);
  assert.equal(res.oilAfterMl, 0);
  assert.equal(res.oilShort, true, "60 ml needed, 50 ml left");
  assert.equal(res.alcoholPct, 68);
  assert.equal(res.alcoholUsedMl, 136);
  assert.equal(res.alcoholName, "Perfumers Alcohol (Ethanol 96)");
  assert.deepEqual(
    res.lines.map((l) => [l.ingredientId, l.grams, l.short]),
    [["fix", 2, false], ["amb", 2, true], ["eth", 136 * 0.81, false]],
    "alcohol is lighter than water: 0.81 g per ml",
  );
  assert.equal(res.shortCount, 2, "oil + ambrocenide");
  assert.ok(run({ includeAlcohol: false }).lines.every((l) => l.kind === "additive"), "alcohol can be left out");
});

test("a material used as an additive and as the alcohol is one line with both amounts", () => {
  const r = run({ additives: [{ ingredientId: "eth", percentage: 10 }] });
  assert.equal(r.lines.length, 1);
  assert.ok(Math.abs(r.lines[0].grams - (20 + 120 * 0.81)) < 1e-9);
});

test("what cannot be taken is reported", () => {
  assert.equal(run({ additives: [{ ingredientId: "deleted", percentage: 1 }] }).missingAdditives, 1);
  const dry = run({ ingredients: ING.filter((i) => i.id !== "eth") });
  assert.equal(dry.alcoholName, null);
  assert.ok(dry.alcoholUsedMl > 0 && dry.lines.every((l) => l.kind === "additive"));
});

test("a run that makes no sense is refused in words", () => {
  const ok = { units: 1, volumeMl: 50, concentratePercent: 30, additives: [] };
  assert.equal(oilRunProblem(ok), null);
  assert.equal(oilRunProblem({ ...ok, units: 1.5 }), "Units must be a whole number from 1 to 10,000.");
  assert.equal(oilRunProblem({ ...ok, volumeMl: 0 }), "Volume must be more than 0 ml.");
  assert.equal(oilRunProblem({ ...ok, concentratePercent: 0 }), "Concentrate must be more than 0% and at most 100%.");
  assert.equal(oilRunProblem({ ...ok, additives: [{ ingredientId: "fix", percentage: -1 }] }), "An additive cannot be below 0%.");
  assert.equal(oilRunProblem({ ...ok, concentratePercent: 95, additives: [{ ingredientId: "fix", percentage: 6 }] }), "Oil and additives come to more than 100%.");
  assert.ok(oilRunProblem({ ...ok, volumeMl: NaN }));
});

test("every size of a production has to make sense", () => {
  const of = (...sizes: { units: number; volumeMl: number }[]) => oilSizesProblem({ sizes, concentratePercent: 30, additives: [] });
  assert.equal(of({ units: 1, volumeMl: 50 }, { units: 2, volumeMl: 100 }), null);
  assert.equal(of(), "Add a size first.");
  assert.equal(of({ units: 1, volumeMl: 50 }, { units: 2, volumeMl: 0 }), "Volume must be more than 0 ml.");
  assert.equal(of({ units: 1, volumeMl: 50 }, { units: 2, volumeMl: 50 }), "50 ml is there twice. Put those bottles in one row.");
  assert.equal(of(...Array.from({ length: 21 }, (_, i) => ({ units: 1, volumeMl: i + 1 }))), "Record at most 20 sizes at once.");
});

test("a Production batch's oil is already bottled, a weighed one is not", () => {
  assert.equal(canBottle({ id: "x1" }), true);
  assert.equal(canBottle({ id: "batch-x1" }), false);
  assert.equal(canBottle({ id: "batch-x1", concentrateOnly: true }), true);
});

test("the database script is additive and safe to run twice", () => {
  const sql = fs.readFileSync(path.join(__dirname, "..", "scripts", "add-inspired-oil-stock.sql"), "utf8");
  assert.match(sql, /ALTER TABLE "inspired_oils" ADD COLUMN IF NOT EXISTS "used_quantity" double precision DEFAULT 0 NOT NULL;/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS "concentrate_only" boolean DEFAULT false NOT NULL;/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS "inspired_oil_runs"/);
  assert.match(sql, /REFERENCES "inspired_oils"\s*\("id"\) ON DELETE CASCADE/i);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS "inspired_oil_runs_oil_idx"/);
  assert.ok(!/\b(DROP|DELETE FROM|UPDATE|TRUNCATE)\b/i.test(sql));
});
