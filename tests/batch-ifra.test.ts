import assert from "node:assert/strict";
import { test } from "node:test";
import type { Component, Ingredient } from "../src/db/schema";
import { batchIfra } from "../src/lib/batchIfra";
import { weighedComponents } from "../src/lib/batchRecord";
import { analyseFormula } from "../src/lib/calc";

const m = (id: string, ifraLimit: number | null, type = "natural") => ({ id, name: id, type, ifraLimit, dilution: 100, pricePerG: 1, note: "base", family: "woody", impact: 5 }) as unknown as Ingredient;
const library = [m("Oakmoss", 0.1), m("Rose", 5), m("Iris", null), m("Zest", 0), m("DPG", null, "solvent")];
const line = (refId: string, parts: number, dilution = 100) => ({ kind: "ingredient" as const, refId, parts, dilution });
const recipe: Component[] = [line("Oakmoss", 5, 10), line("Rose", 20), line("Iris", 30), line("Zest", 5), line("DPG", 40)];
const check = (concentration: number, components = recipe) => batchIfra(analyseFormula(components, library, [], { concentration }));

test("the limits are checked at the batch's own concentration", () => {
  // Neat oakmoss is 0.5% of the compound: 0.075% of the product at 15, 0.09% at 18, 0.125% at 25.
  assert.deepEqual([check(15).over, check(15).near], [[], []]);
  assert.deepEqual([check(18).over.length, check(18).near.map((f) => f.name)], [0, ["Oakmoss"]]);
  const { over } = check(25);
  assert.deepEqual(over.map((f) => [f.name, Number(f.inProduct.toFixed(3)), f.limit]), [["Oakmoss", 0.125, 0.1]]);
});

test("a material with no limit recorded is named, and a carrier is not", () => {
  assert.deepEqual(check(15).unchecked, ["Iris", "Zest"]);
  assert.equal(check(15, [line("gone", 1)]).missing, 1);
});

test("a weighed batch is judged on what went on the scale", () => {
  const weighed = (oakmoss: number) => weighedComponents([{ refId: "Oakmoss", kind: "ingredient", dilution: 10, actualG: oakmoss }, { refId: "DPG", kind: "ingredient", dilution: 100, actualG: 95 }]);
  assert.equal(check(15, weighed(5)).over.length, 0);
  assert.equal(check(15, weighed(10)).over.length, 1);
});
