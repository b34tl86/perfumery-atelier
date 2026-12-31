import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { costNote, ifraStatus, isAvailable, lineFlags, materialCount } from "../src/lib/formulaHealth";
import { costMoney } from "../src/lib/currency";

const line = (id: string, over: Partial<{ ifraLimit: number | null; pricePerG: number }> = {}) => ({
  ingredient: { id, ifraLimit: 0 as number | null, pricePerG: 1, ...over },
});

test("IFRA says Clear only when every material has a limit and none is exceeded", () => {
  const all = [line("a", { ifraLimit: 5 }), line("b", { ifraLimit: 2 })];
  assert.deepEqual(ifraStatus(all, 0, 0), { headline: "Clear", tone: "ok", detail: "all 2 materials have a limit" });
});

test("materials are counted once each, with the ones out of stock or gone from the library", () => {
  const line = (id: string, stockG: number) => ({ ingredient: { id, stockG } });
  assert.deepEqual(materialCount({ lines: [line("a", 5), line("b", 0), line("a", 5), line("b", 0)], unresolved: [{ refId: "x" }, { refId: "x" }] }), { all: 3, missing: 2 });
  assert.deepEqual(materialCount({ lines: [], unresolved: [] }), { all: 0, missing: 0 });
});

test("the availability filter goes by the same count as the Materials column", () => {
  const shown = (all: number, missing: number) => ["", "ready", "missing", "partial"].filter((f) => isAvailable({ all, missing }, f));
  assert.deepEqual(shown(5, 0), ["", "ready"]);
  assert.deepEqual(shown(5, 2), ["", "missing", "partial"]);
  assert.deepEqual(shown(5, 5), ["", "missing"], "with nothing in stock it is not partly available");
  assert.deepEqual(shown(0, 0), [""], "an empty formula is not ready to make");
});

test("with limits missing, IFRA reports what was checked instead of claiming Clear", () => {
  const some = [line("a", { ifraLimit: 5 }), line("b"), line("c", { ifraLimit: null }), line("a", { ifraLimit: 5 })];
  // 'a' appears twice (directly and through an accord) and is one material.
  assert.deepEqual(ifraStatus(some, 0, 0), { headline: "None over", tone: "default", detail: "1 of 3 materials have a limit" });
  assert.deepEqual(ifraStatus([line("a"), line("b")], 0, 0), { headline: "Not checked", tone: "warn", detail: "no material has a limit" });
  assert.deepEqual(ifraStatus([], 0, 0), { headline: "—", tone: "default", detail: "no materials yet" });
});

test("a carrier solvent is not a material left unchecked", () => {
  const lines = [line("a", { ifraLimit: 5 }), { ingredient: { id: "dpg", ifraLimit: 0, pricePerG: 1, type: "solvent" } }];
  assert.deepEqual(ifraStatus(lines, 0, 0), { headline: "Clear", tone: "ok", detail: "all 1 materials have a limit" });
});

test("a breach or a near miss still leads, whatever the coverage", () => {
  const some = [line("a", { ifraLimit: 5 }), line("b")];
  assert.equal(ifraStatus(some, 2, 1).headline, "2 over");
  assert.equal(ifraStatus(some, 2, 1).tone, "danger");
  assert.equal(ifraStatus(some, 0, 1).headline, "1 near");
  assert.equal(ifraStatus(some, 0, 1).tone, "warn");
  assert.equal(ifraStatus(some, 0, 1).detail, "1 of 2 materials have a limit");
});

test("the cost says when it leaves materials out", () => {
  assert.equal(costNote([line("a"), line("b", { pricePerG: 2 })]), null);
  assert.equal(costNote([line("a", { pricePerG: 0 }), line("b")]), "1 material unpriced");
  assert.equal(costNote([line("a", { pricePerG: 0 }), line("b", { pricePerG: 0 }), line("a", { pricePerG: 0 })]), "2 materials unpriced");
});

test("a line is marked for what is wrong with its material, in words", () => {
  assert.deepEqual(lineFlags({ deletedAt: new Date(), owned: true, stockG: 0 }), ["deleted"]);
  assert.deepEqual(lineFlags({ deletedAt: null, owned: true, stockG: 0 }), ["out"]);
  assert.deepEqual(lineFlags({ deletedAt: null, owned: false, stockG: 0 }), ["wishlist"]);
  assert.deepEqual(lineFlags({ deletedAt: null, owned: true, stockG: 4 }), []);
});

test("the formula page uses them, and its sheet follows the rest of the app", () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");
  const bench = read("components", "FormulaBench.tsx");
  assert.ok(bench.includes("ifraStatus(") && bench.includes("costNote(") && bench.includes("lineFlags("));
  const accord = read("components", "AccordBench.tsx");
  assert.ok(accord.includes("ifraStatus(") && accord.includes("costNote("), "the accord page is as honest as the formula page");
  assert.ok(!/nearLimit\.length\} near` : "Clear"/.test(accord), "and has no unconditional Clear either");
  // The name was pinned while the sheet scrolled sideways; stacked rows (phone-sheet.test.ts) replaced that.
  assert.ok(!bench.includes("max-sm:sticky"), "the name column is no longer pinned");
  assert.ok(!/breaches\.length > 0 \? `\$\{breaches\.length\} over` : nearLimit\.length > 0 \? `\$\{nearLimit\.length\} near` : "Clear"/.test(bench), "the unconditional Clear is gone");
  const sheet = bench.slice(bench.indexOf('handleSort("alpha")') - 400, bench.indexOf('handleSort("cost")') + 300);
  assert.ok(!sheet.includes('className="uppercase'), "sheet headers are sentence case");
  for (const file of ["FormulaBench.tsx", "FormulaVisuals.tsx", "FormulaMeta.tsx", "Substitutes.tsx", "EvaluationsPanel.tsx", "ComponentPicker.tsx"]) {
    assert.ok(!/text-\[(9|10)px\]/.test(read("components", file)), `no text under 11px in ${file}`);
  }
  assert.ok(!read("components", "ui.tsx").includes('"px-2.5 py-1.5 text-[10px]"'), "dense table headings are 11px too");
  for (const label of ["Parts for ", "Dilution for ", "Comment on "]) assert.ok(bench.includes(label), `line inputs are labelled: ${label}`);
  const addRow = bench.slice(bench.indexOf("<ComponentPicker"), bench.indexOf("<ComponentPicker") + 1400);
  assert.ok(!addRow.includes("Concentration %"), "concentration is not part of adding a line");
  assert.ok(bench.includes("Concentration %"), "and is still on the page");
});

test("a cost never passes off a missing price as zero", () => {
  assert.equal(costMoney(12.5, 0), "AED 12.50");
  assert.equal(costMoney(0, 0), "AED 0.00", "priced in full, and nothing used");
  assert.equal(costMoney(12.5, 2), "≥ AED 12.50", "the true cost can only be higher");
  assert.equal(costMoney(0, 1), "—", "nothing is known");
});
