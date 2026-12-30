import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isWeighed, resizeDraw, sizeChanged, splitWeighed, stockChanges } from "../src/lib/batchEdit";
import type { Movement } from "../src/lib/stock";

/** 50 ml at 20%, density 1: 10 g of compound and 40 g of alcohol. The s ran out at 3 g. */
const size = { volumeMl: 50, concentration: 20, density: 1, units: 1 };
const deductions: Movement[] = [
  { ingredientId: "s", grams: 5, takenG: 3, cost: 10 },
  { ingredientId: "eth", grams: 40, takenG: 40 },
  { ingredientId: "m", grams: 0.5, takenG: 0.5, cost: 1, dilution: 10 },
];
const prior = { ...size, deductions };
const bottles = [{ ingredientId: "m", percent: 10, stockG: 3 }];
const ethanol = { id: "eth", name: "Ethanol 96", type: "solvent", owned: true, stockG: 460 };
/** Another one, that new batches would take now. */
const newer = { ...ethanol, id: "other", stockG: 900 };
const round = (n: number) => Number(n.toFixed(9));
/** Grams by material, and by material:strength for a diluted bottle. */
const drawn = (moves: Movement[]) => Object.fromEntries(moves.map((m) => [m.dilution ? `${m.ingredientId}:${m.dilution}` : m.ingredientId, round(m.grams)]));
const resize = (over: Partial<typeof size>, from = prior, library = [ethanol]) => resizeDraw(from, { ...size, ...over }, library, bottles);

test("twice the volume takes twice as much, the bottle first", () => {
  const moves = resize({ volumeMl: 100 });
  assert.deepEqual(drawn(moves), { m: 0.2, s: 10, eth: 80, "m:10": 0.8 });
  const cost = Object.fromEntries(moves.map((m) => [`${m.ingredientId}${m.dilution ?? ""}`, m.cost === undefined ? undefined : round(m.cost)]));
  assert.deepEqual(cost, { m: 0.4, s: 20, eth: undefined, m10: 1.6 }, "at what each gram cost on the day");
  assert.ok(moves.every((m) => !("takenG" in m)), "what stock gives is not known yet");
});

test("a new strength moves the alcohol the other way", () => {
  assert.deepEqual(drawn(resize({ concentration: 10 })), { s: 2.5, eth: 45, "m:10": 0.25 });
});

test("a formula's own ethanol is resized, the bottling alcohol is worked out", () => {
  const own = { ...prior, deductions: deductions.map((d) => (d.ingredientId === "eth" ? { ...d, grams: 42 } : d)) };
  assert.equal(drawn(resize({ concentration: 10 }, own)).eth, 46);
});

test("alcohol that was never drawn is not drawn now", () => {
  const dry = { ...prior, deductions: deductions.filter((d) => d.ingredientId !== "eth") };
  assert.deepEqual(drawn(resize({ volumeMl: 100 }, dry)), { m: 0.2, s: 10, "m:10": 0.8 });
});

test("a strength of 100% needs no alcohol, and leaves no empty line for it", () => {
  assert.ok(!("eth" in drawn(resize({ concentration: 100 }))));
});

test("an alcohol that was replaced is still resized with the batch", () => {
  for (const old of [ethanol, { ...ethanol, owned: false }, { ...ethanol, deletedAt: new Date() }]) {
    assert.deepEqual(drawn(resize({ volumeMl: 100 }, prior, [old, newer])), { m: 0.2, s: 10, eth: 80, "m:10": 0.8 });
    assert.deepEqual(drawn(resize({ concentration: 10 }, prior, [old, newer])), { s: 2.5, eth: 45, "m:10": 0.25 }, "also at another strength");
  }
});

test("a strength put to 100% by mistake and back takes its alcohol again", () => {
  const neat = { ...size, concentration: 100, deductions: resize({ concentration: 100 }) };
  assert.equal(drawn(resizeDraw(neat, size, [ethanol], bottles)).eth, 40);
});

test("a formula's own ethanol keeps its price, and bottling alcohol has none", () => {
  const own = { ...prior, deductions: deductions.map((d) => (d.ingredientId === "eth" ? { ...d, grams: 42, cost: 4 } : d)) };
  assert.equal(round(resize({ concentration: 10 }, own).find((m) => m.ingredientId === "eth")!.cost!), 2);
});

test("a batch that took nothing takes nothing", () => {
  assert.deepEqual(resize({ volumeMl: 100 }, { ...prior, deductions: [] }), []);
});

test("stock goes back by what was taken, not by what was needed", () => {
  const materials = [{ id: "s", stockG: 0 }, { id: "eth", stockG: 460 }, { id: "m", stockG: 100 }];
  const at = (volumeMl: number) => stockChanges(deductions, resize({ volumeMl }), materials, bottles);
  const { ingredientId, ...half } = at(25).find((c) => c.ingredientId === "s")!;
  assert.deepEqual([ingredientId, half], ["s", { change: 0.5, have: 0, after: 0.5, short: false }]);
  const twice = at(100);
  assert.equal(twice[0].ingredientId, "s", "what runs short comes first");
  assert.deepEqual([twice[0].after, twice[0].short], [0, true]);
  const bottle = twice.find((c) => c.dilution === 10)!;
  assert.deepEqual([bottle.change, bottle.have, bottle.after].map(round), [-3, 3, 0], "a bottle is counted in grams of solution");
});

test("a weighed batch is shared over more units", () => {
  const weighed = { volumeMl: 115, concentration: 100, density: 0.87, units: 1 };
  assert.deepEqual(splitWeighed(weighed, 10), { ...weighed, volumeMl: 11.5, units: 10 });
  assert.equal(round(splitWeighed(weighed, 3).volumeMl * 3), 115);
});

test("only a figure that sets the size changes the size", () => {
  assert.equal(sizeChanged(prior, { ...size }), false);
  for (const k of ["volumeMl", "concentration", "density", "units"] as const) assert.equal(sizeChanged(prior, { ...size, [k]: size[k] + 1 }), true, k);
});

test("a batch is known as weighed by its oil, or by its notes when it is older than the mark", () => {
  const b = { concentration: 100, notes: null };
  assert.equal(isWeighed(b, { concentrateOnly: true }), true);
  assert.equal(isWeighed({ ...b, notes: "Weighed on bench scale. Target: 4.000g, Actual: 4.000g" }), true);
  assert.equal(isWeighed(b), false, "a batch recorded at 100% was not weighed");
});

const source = (f: string) => readFileSync(`src/${f}`, "utf8");

test("every batch row has Edit, for people who may record one", () => {
  const list = source("components/ProductionClient.tsx");
  assert.match(list, /can\("production", "edit"\) && \(\s*<Button[^>]*onClick=\{\(\) => setEditTarget\(b\)\}[^>]*aria-label=\{`Edit batch \$\{b\.code\}`\}/);
  assert.match(source("app/production/page.tsx"), /concentrateOnly/, "the page says which were weighed");
});

test("the window sends its copy's version, and previews with the maths the save uses", () => {
  const form = source("components/EditBatchForm.tsx");
  assert.match(form, /await updateBatch\(/);
  assert.doesNotMatch(form, /saveBatch/);
  assert.match(form, /name="rev" value=\{batch\.rev/);
  assert.match(form, /import \{[^}]*resizeDraw[^}]*stockChanges[^}]*\} from "@\/lib\/batchEdit"/);
});
