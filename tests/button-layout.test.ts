import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";

const src = (f: string) => fs.readFileSync(path.join(__dirname, "..", "src", "components", f), "utf8").replace(/\r\n/g, "\n");
const header = (f: string) => src(f).split("<PageHeader")[1].split(/\n {6,8}\/>\n/)[0];

test("a page's header holds actions; how the list looks sits with the list", () => {
  for (const f of ["LibraryClient.tsx", "IngredientsClient.tsx", "InspiredOilsClient.tsx"]) {
    assert.doesNotMatch(header(f), /<ViewSwitch/, f);
    assert.match(src(f), /<div className="m-view">[\s\S]*?<ViewSwitch/, f);
  }
  assert.doesNotMatch(header("ShoppingClient.tsx"), /m-seg/);
});

test("selected rows use one bar, with Delete apart from the safe buttons", () => {
  for (const f of ["AccordBench.tsx", "FormulaBench.tsx", "IngredientsClient.tsx", "InspiredOilsClient.tsx", "LibraryClient.tsx", "ShoppingClient.tsx"]) {
    assert.match(src(f), /<SelectionBar/, f);
    assert.doesNotMatch(src(f), /selected\.size\} selected<\/span>\s*<div className="flex gap-2">/, f);
  }
});

test("a window's main button comes last, after Cancel or Close", () => {
  for (const f of ["AccordBench.tsx", "BulkEditModal.tsx", "DilutionCalculator.tsx", "FormulaBench.tsx", "LabelPrintDialog.tsx", "LabelsClient.tsx", "MaterialImport.tsx", "OilImport.tsx", "WeighMode.tsx"]) {
    const foot = src(f).split(/footer=\{/)[1].split(/\n +\}\n +>/)[0];
    const main = foot.lastIndexOf('variant="primary"');
    const out = Math.max(...["Cancel", "Close"].map((w) => foot.search(new RegExp(`(>|\\s)${w}\\s*</Button>`))));
    assert.ok(main > 0 && out > 0 && out < main, f);
  }
  const material = src("MaterialModal.tsx").split('key="edit-actions"')[1].split("\n        )")[0];
  const at = ["Remove from library", "Cancel", "Save changes"].map((w) => material.indexOf(w));
  assert.deepEqual(at, [...at].sort((a, b) => a - b), "Remove, Cancel, Save");
  assert.ok(at.every((i) => i >= 0));
});

test("one white button leads: list items and batch cards use grey, and a batch's Delete is in a menu", () => {
  assert.doesNotMatch(src("ShoppingClient.tsx"), /m-btn-pill-primary/);
  const lot = src("ProductionClient.tsx").split('className={`m-lot')[1].split("</li>")[0];
  assert.match(lot, /<MoreMenu about=/);
  assert.doesNotMatch(lot, /variant="danger"/);
});

test("Shopping has the same one Import / Export button, and keeps its order preview", () => {
  const head = header("ShoppingClient.tsx");
  assert.equal(head.match(/<ExportMenu/g)?.length, 1);
  assert.match(head, /onImport=/);
  assert.doesNotMatch(head, /Export order/);
  assert.match(head, /onPreview=/);
});

test("ticked rows are exported from the page's own button, not a second one", () => {
  for (const f of ["IngredientsClient.tsx", "InspiredOilsClient.tsx", "LibraryClient.tsx", "ShoppingClient.tsx"]) {
    assert.match(header(f), /selected`/, f);
    const bar = src(f).split("<SelectionBar")[1].split(/\/SelectionBar>|\/>\n/)[0];
    assert.doesNotMatch(bar, /ExportMenu/, f);
  }
});
