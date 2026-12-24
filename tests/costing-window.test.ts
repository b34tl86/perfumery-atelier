import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const src = (f: string) => fs.readFileSync(path.join(__dirname, "..", "src", "components", f), "utf8").replace(/\r\n/g, "\n");
const win = src("InspiredOilsClient.tsx").split("function CostingDashboard(")[1].split("function OilLabelDialog(")[0].split("<Modal")[1];
const inOrder = (...parts: string[]) => {
  const at = parts.map((p) => win.indexOf(p));
  assert.ok(at.every((i) => i >= 0), `all present: ${parts.map((p, i) => `${p}=${at[i]}`).join(", ")}`);
  assert.deepEqual(at, [...at].sort((a, b) => a - b), parts.join(" → "));
};

test("the costing window opens on the answer, then what sets it, then the rest", () => {
  inOrder('aria-label="Result"', "Target sell price", "Total bottle", "Gross profit", "Bottling Production Formula", "Material Cost Table", "<OilBottling", "Base Oil Identity");
  assert.match(win, /aria-label="Result"[^>]*className="[^"]*sticky/, "it stays in view while the inputs change");
});

test("nothing was lost from the costing window", () => {
  for (const label of ["Volume (ml)", "Concentrate (%)", "Profit on top of cost (%)", "Bottle + cap", "Box + label", "Labor (", "Overhead (%)", "Search additive", "Dose (%)", "Quick select fixatives", "Material cost", "Fixed additives", "Internal name", "Recreated by", "Supplier", "Description", "Batch vol", "Batch cost", "Delete Oil", "<ExportMenu", "Print label", "Save Configuration"])
    assert.ok(win.includes(label), label);
});

test("the window and Settings ask for profit the same way, and an untouched margin is saved as it was", () => {
  const settings = src("SettingsClient.tsx");
  assert.match(settings, /Profit on top of cost \(%\)/);
  assert.match(settings, /type="hidden" name="defaultTargetMargin"/);
  assert.doesNotMatch(win + settings, /gross margin/i);
  assert.match(src("InspiredOilsClient.tsx"), /useState\(oil\.targetMargin \?\?/, "the stored margin is kept, not converted back and forth");
});

test("no card sits inside a card", () => {
  assert.doesNotMatch(win, /<Panel|m-box/);
  assert.doesNotMatch(src("OilBottling.tsx"), /m-box/);
});
