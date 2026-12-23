import assert from "node:assert/strict";
import test from "node:test";
import { analyseFormula, stockDraw } from "../src/lib/calc";
import type { Accord, Component, Ingredient } from "../src/db/schema";

const mat = (id: string, stockG: number) => ({ id, name: id, stockG, dilution: 100, pricePerG: 1, note: "heart", family: "woody", impact: 5, ifraLimit: null }) as unknown as Ingredient;
const line = (refId: string, parts: number, kind = "ingredient") => ({ refId, parts, kind, dilution: kind === "accord" ? null : 100 }) as unknown as Component;

test("a material dosed directly and through an accord draws on one bottle", () => {
  const accord = { id: "acc", name: "Acc", components: [line("iso", 1)] } as unknown as Accord;
  // 6 g directly and 6 g through the accord: either fits in 10 g, both together do not.
  const analysis = analyseFormula([line("iso", 6), line("acc", 6, "accord"), line("rose", 8)], [mat("iso", 10), mat("rose", 50)], [accord], { concentration: 100 });
  const draw = stockDraw(analysis, 20);
  assert.deepEqual(draw.map((d) => [d.ingredient.id, d.needed, d.short]), [["iso", 12, true], ["rose", 8, false]]);
  assert.equal(draw[0].after, -2);
});
