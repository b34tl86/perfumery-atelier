import assert from "node:assert/strict";
import fs from "node:fs";
import { afterEach, test } from "node:test";
import type { Ingredient } from "../src/db/schema";
import { analyseFormula, diffFormulas } from "../src/lib/calc";
import { moneyChange, showMoneyIn } from "../src/lib/currency";

const library = ["Rose", "Musk", "Iris", "Cedar"].map((id, i) => ({ id, name: id, pricePerG: i + 1, dilution: 10, note: "heart", family: "floral", impact: 5, tenacity: 10, descriptors: [] })) as unknown as Ingredient[];
type Line = [id: string, parts: number, dilution?: number];
const lines = (l: Line[]) => l.map(([refId, parts, dilution = 100]) => ({ kind: "ingredient" as const, refId, parts, dilution }));
const analyse = (l: Line[], concentration = 20) => analyseFormula(lines(l), library, [], { concentration, alcoholPricePerG: 0.01 });
const compare = (a: Line[], b: Line[], concentration?: number) => diffFormulas(analyse(a, concentration), analyse(b, concentration));
const statuses = (d: ReturnType<typeof diffFormulas>) => Object.fromEntries(d.rows.map((r) => [r.ingredient.id, r.status]));
const base: Line[] = [["Rose", 10], ["Musk", 70], ["Iris", 20]];
const times = (l: Line[], k: number) => l.map(([id, parts, d]) => [id, Number((parts * k).toFixed(3)), d] as Line);

afterEach(() => showMoneyIn("AED", 1));

for (const concentration of [20, 100]) // a formula, and an accord, which is compared neat
  test(`a change of strength is a change, at ${concentration}%`, () => {
    const d = compare([["Rose", 10, 10], ["Musk", 90]], [["Rose", 10, 100], ["Musk", 90]], concentration);
    assert.deepEqual(statuses(d), { Rose: "strength", Musk: "same" });
    assert.equal(d.changed, 1);
    assert.deepEqual(d.rows[0].strength, { a: "10%", b: "100%" }, "and it is listed first, though its share did not move");
  });

test("a material used at two strengths: which ones, and how much of each", () => {
  const two: Line[] = [["Rose", 5, 10], ["Rose", 5, 100], ["Musk", 90]];
  assert.deepEqual(compare([["Rose", 10, 10], ["Musk", 90]], two).rows[0].strength, { a: "10%", b: "10% + 100%" });
  const mix = compare(two, [["Rose", 8, 10], ["Rose", 2, 100], ["Musk", 90]]);
  assert.deepEqual([mix.changed, mix.rows[0].status, mix.rows[0].strength], [1, "strength", { a: "55% overall", b: "28% overall" }]);
  assert.equal(compare(two, [two[1], two[2], two[0]]).changed, 0, "their order says nothing");
});

test("a dose and a strength changed together say both", () => {
  const row = compare([["Rose", 10, 10], ["Musk", 90]], [["Rose", 1, 100], ["Musk", 90]]).rows.find((r) => r.ingredient.id === "Rose")!;
  assert.deepEqual([row.status, row.strength], ["lowered", { a: "10%", b: "100%" }]);
});

test("the same recipe at another batch size has no differences", () => {
  for (const k of [10, 0.1, 3.333, 1 / 3]) {
    const d = compare(base, times(base, k));
    assert.equal(d.changed, 0, String(k));
    assert.ok(d.rows.every((r) => r.status === "same"), String(k));
  }
});

test("at another batch size, only what was edited is a change", () => {
  const bigger = times(base, 10);
  bigger[2] = ["Iris", 240];
  const d = compare(base, bigger);
  assert.deepEqual(statuses(d), { Iris: "raised", Musk: "shifted", Rose: "shifted" });
  assert.deepEqual([d.changed, Math.round(d.scale)], [1, 10]);
  assert.deepEqual(statuses(compare(base, [...times(base, 10), ["Cedar", 50]])), { Cedar: "added", Musk: "shifted", Iris: "shifted", Rose: "shifted" });
});

test("two recipes with nothing in common are not a bigger batch of each other", () => {
  assert.equal(compare([["Rose", 10]], [["Musk", 100]]).scale, 1);
});

test("at the same size, an untouched dose stays shifted and an edited one does not", () => {
  assert.deepEqual(statuses(compare(base, [...base, ["Cedar", 5]])), { Cedar: "added", Musk: "shifted", Iris: "shifted", Rose: "shifted" });
  // Two of three doubled: the third was left alone, so this is not a bigger batch.
  const d = compare(base, [["Rose", 20], ["Musk", 70], ["Iris", 40]]);
  assert.deepEqual([d.scale, statuses(d)], [1, { Musk: "shifted", Iris: "raised", Rose: "raised" }]);
});

test("a cost change shows whenever the two costs written differ, in the currency on screen", () => {
  const change = (a: number, b: number) => moneyChange(a, b, { decimals: 3 }).text;
  assert.equal(change(0.101, 0.104), "+AED 0.003");
  assert.equal(change(0.1004, 0.1006), "+AED 0.001");
  assert.equal(change(0.1001, 0.1002), "—");
  assert.equal(change(2, 1.5), "−AED 0.500");
  showMoneyIn("USD", 4);
  assert.equal(change(2, 6), "+USD 1.000");
});

test("a lower cost is green, a higher one red, and an amount neither", () => {
  const page = fs.readFileSync("src/components/CompareClient.tsx", "utf8");
  assert.match(page, /cost\.by < 0 \? "text-ok" : "text-danger"/);
  assert.match(page, /tone = "text-bright"/);
});
