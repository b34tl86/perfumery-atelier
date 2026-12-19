import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_BENCH_PREFS, toBenchPrefs } from "../src/lib/benchPrefs";
import { grams } from "../src/lib/format";
import { benchCounts, isBelowLevel, isLowStock, needsBuying, reorderList, toBuyList } from "../src/lib/benchCounts";

const saved = {
  houseName: "Maison Rivera Perfumery",
  lowStockThresholdGrams: 15,
  retestAlertIntervalDays: 180,
  balancePrecision: "0.01",
  defaultTrialBatchSize: 20,
  defaultCarrierSolvent: "Ethanol 96° (SDA 40-B)",
};

test("saved settings become the preferences the bench reads", () => {
  assert.deepEqual(toBenchPrefs(saved), {
    houseName: "Maison Rivera Perfumery",
    lowStockFloorG: 15,
    retestWindowDays: 180,
    weighDecimals: 2,
    defaultBatchG: 20,
    defaultSolvent: "Ethanol 96° (SDA 40-B)",
    printFontId: null,
    printLogoId: null,
  });
});

test("nonsense in a setting falls back to how the app behaved before", () => {
  const p = toBenchPrefs({ houseName: "  ", lowStockThresholdGrams: -5, retestAlertIntervalDays: 0, balancePrecision: "fine", defaultTrialBatchSize: Number.NaN, defaultCarrierSolvent: " " });
  assert.deepEqual(p, DEFAULT_BENCH_PREFS);
  assert.deepEqual(DEFAULT_BENCH_PREFS, { houseName: "", lowStockFloorG: 0, retestWindowDays: 30, weighDecimals: 3, defaultBatchG: 100, defaultSolvent: "", printFontId: null, printLogoId: null });
  for (const [precision, decimals] of [["1", 0], ["0.1", 1], ["0.01", 2], ["0.001", 3], ["0.0001", 4]] as const) {
    assert.equal(toBenchPrefs({ ...saved, balancePrecision: precision }).weighDecimals, decimals);
  }
});

test("grams shows three decimals unless told otherwise", () => {
  assert.equal(grams(1.23456), "1.235 g");
  assert.equal(grams(0), "0.000 g");
  assert.equal(grams(1.23456, 2), "1.23 g");
  assert.equal(grams(0, 1), "0.0 g");
  assert.equal(grams(Number.NaN, 2), "—");
});

const mat = (id: string, stockG: number, reorderG: number, owned = true) => ({ id, name: id, owned, stockG, reorderG, pricePerG: 1, note: "heart", deletedAt: null as Date | null });

test("the low-stock floor is the level for a material that has none of its own", () => {
  // No level of its own, 10 g on the shelf.
  const bare = mat("bare", 10, 0);
  assert.equal(isBelowLevel(bare), false, "without a floor it has nothing to be below");
  assert.equal(isBelowLevel(bare, 15), true);
  assert.equal(isLowStock(bare, 15), true);
  assert.equal(needsBuying(bare, 15), true);
  assert.equal(isLowStock(mat("plenty", 20, 0), 15), false);
  // Its own level always wins over the floor, in both directions.
  assert.equal(isLowStock(mat("own-low-level", 10, 5), 15), false);
  assert.equal(isLowStock(mat("own-high-level", 20, 30), 15), true);
  // Exactly at the floor is not below it, as with a material's own level.
  assert.equal(isLowStock(mat("at-floor", 15, 0), 15), false);
  assert.equal(needsBuying(mat("wish", 0, 0, false), 15), true);
});

test("counts and lists agree with each other at any floor", () => {
  const rows = [mat("bare", 10, 0), mat("plenty", 50, 0), mat("own", 3, 5), mat("out", 0, 0), mat("wish", 0, 0, false)];
  for (const floor of [0, 15]) {
    const c = benchCounts(rows, [], [], floor);
    assert.equal(c.low, reorderList(rows, floor).length);
    assert.equal(c.toBuy, toBuyList(rows, floor).length);
  }
  assert.deepEqual(reorderList(rows, 0).map((m) => m.id), ["out", "own"]);
  assert.deepEqual(reorderList(rows, 15).map((m) => m.id), ["out", "own", "bare"]);
  assert.equal(benchCounts(rows, [], [], 0).toBuy, 2, "own and wish; nothing to order for 'out' without a level");
  assert.equal(benchCounts(rows, [], [], 15).toBuy, 4, "with a floor, out and bare can be topped up to it");
});

test("every preference is read by a component, not just stored", () => {
  const dir = path.join(__dirname, "..", "src");
  const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx$/.test(e.name) ? [path.join(d, e.name)] : []));
  const consumers = walk(dir).filter((f) => !/bench-prefs\.tsx$/.test(f)).map((f) => fs.readFileSync(f, "utf8")).filter((s) => s.includes("useBenchPrefs("));
  for (const key of Object.keys(DEFAULT_BENCH_PREFS)) {
    assert.ok(consumers.some((s) => new RegExp(`\\b${key}\\b`).test(s)), `${key} is used by a component`);
  }
});

test("the counting rules are never handed to filter or map bare", () => {
  // Array callbacks pass the row index second, which these rules would read as the floor.
  const dir = path.join(__dirname, "..", "src");
  const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
  const offenders = walk(dir).filter((f) => /\((needsBuying|isLowStock|isBelowLevel|levelOf)\)|match: (needsBuying|isLowStock|isBelowLevel)\b/.test(fs.readFileSync(f, "utf8")));
  assert.deepEqual(offenders.map((f) => path.relative(dir, f)), []);
});
