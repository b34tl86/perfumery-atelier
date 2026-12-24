import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", "components", ...p), "utf8");

test("the formula and accord sheets share one toolbar, so they cannot drift apart", () => {
  for (const [file, noun] of [["FormulaBench.tsx", "formula"], ["AccordBench.tsx", "accord"]]) {
    const src = read(file);
    assert.ok(new RegExp(`<SheetControls\\s+noun="${noun}"`).test(src), `${file} uses the shared toolbar`);
    assert.ok(!src.includes('aria-label="Normalise the parts"'), `${file} no longer builds its own`);
    assert.ok(!src.includes("Lock Neat %"), `${file} no longer has its own Neat/Weigh switch`);
  }
});

test("the toolbar keeps every control, labelled", () => {
  const bar = read("SheetControls.tsx");
  for (const label of ["Filter the ${noun}", "Sort the ${noun}", "Normalise the parts", "Batch size in grams", "batch-sizes"]) {
    assert.ok(bar.includes(label), `has ${label}`);
  }
  for (const option of ["Mixing order", "Alphabetical", "Odor family", "Tenacity", "Cost contribution", "to 1000 parts", "to 100%", "around a material…", "In stock", "Missing / To buy"]) {
    assert.ok(bar.includes(option), `offers ${option}`);
  }
  assert.ok(/aria-pressed=\{holdNeat\}/.test(bar) && /aria-pressed=\{!holdNeat\}/.test(bar), "the Neat/Weigh switch says which is on");
  assert.ok(bar.includes("{extra}"), "room for what only one sheet has");
});

test("only the formula adds its concentration, and both keep the same handlers as before", () => {
  const formula = read("FormulaBench.tsx");
  const accord = read("AccordBench.tsx");
  assert.ok(formula.includes("extra={") && formula.includes("Concentration"), "concentration stays on the formula");
  assert.ok(!accord.slice(accord.indexOf("<SheetControls")).slice(0, 1500).includes("extra="), "the accord has none");
  assert.ok(formula.includes("onHoldNeat={handleSetHoldNeat}"), "the formula still remembers the Neat/Weigh choice");
  assert.ok(accord.includes("onHoldNeat={setHoldNeat}"));
  for (const src of [formula, accord]) {
    assert.ok(src.includes("sortComponents(choice, \"asc\")") && src.includes("normaliseTo(Number(choice))") && src.includes("setAnchor({ idx: biggest, parts: 100 })"));
  }
});

test("the add-a-line row is the same on both sheets", () => {
  for (const file of ["FormulaBench.tsx", "AccordBench.tsx"]) {
    const src = read(file);
    const at = src.indexOf("<ComponentPicker");
    assert.ok(src.slice(at - 200, at).includes('className="min-w-[240px] flex-1"'), file);
  }
});

test("the toolbar is one wrapping block: find and order, then the batch", () => {
  const bar = read("SheetControls.tsx");
  const root = bar.slice(bar.indexOf("  return (")).match(/<div className="([^"]*)">/)![1].split(" ");
  assert.ok(root.includes("flex") && root.includes("flex-wrap") && !root.includes("space-y-2"), "one flex box, so a phone can wrap it");
});

test("the batch is one field that takes any amount and offers the usual sizes", () => {
  const bar = read("SheetControls.tsx");
  assert.ok(/list=\{`\$\{noun\}-batch-sizes`\}/.test(bar) && bar.includes("<datalist"), "typed or picked");
  assert.ok(!bar.includes("Custom…"), "no separate custom box to make the row wider");
  for (const f of ["FormulaBench.tsx", "AccordBench.tsx"]) assert.ok(read(f).includes("batchPresets={BATCH_PRESETS}") && read(f).includes("onBatchSize={setBatchSize}"), f);
});
