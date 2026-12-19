import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { clampCopies, labelFormat, labelSheetHtml, readyOn, strengthName, type LabelBatch } from "../src/lib/labels";

const src = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8").replace(/\r\n/g, "\n");

const batch: LabelBatch = { code: "B-2612-014", date: "2026-12-19", volumeMl: 50, concentration: 20, formulaName: "Oud Noir", formulaVersion: 3 };
const html = (o: Partial<Parameters<typeof labelSheetHtml>[0]> = {}) =>
  labelSheetHtml({ format: "a4-21", kind: "bench", batch, readyOn: "2027-01-30", houseName: "Maison Rivera", copies: 1, ...o });
const count = (s: string, needle: string) => s.split(needle).length - 1;

test("ready-on adds maturation and maceration days to the batch date", () => {
  assert.equal(readyOn("2026-12-19", 14, 28), "2027-01-30");
});

test("strength names follow the concentration bands", () => {
  assert.deepEqual([25, 20, 18, 15, 10, 5, 3].map(strengthName), [
    "Extrait de parfum", "Extrait de parfum", "Eau de parfum", "Eau de parfum", "Eau de toilette", "Eau de toilette", "Eau de cologne",
  ]);
});

test("copies are whole numbers from 1 to 500", () => {
  assert.deepEqual(["", 0, -3, 2.6, "7", 9999, "abc"].map(clampCopies), [1, 1, 1, 3, 7, 500, 1]);
});

test("an unknown stored format prints on A4", () => {
  assert.equal(labelFormat("roll-62x29"), "roll-62x29");
  assert.equal(labelFormat("dymo"), "a4-21");
  assert.equal(labelFormat(undefined), "a4-21");
});

test("a bench label carries tracking lines and its number in the run", () => {
  const h = html({ copies: 3 });
  for (const s of ["Oud Noir v3", "B-2612-014", "Made 2026-12-19", "Ready 2027-01-30", "50 ml · 20%", "2 of 3"]) assert.ok(h.includes(s), s);
  assert.equal(count(h, 'class="label"'), 3);
});

test("a bottle label carries the house, the product and its strength", () => {
  const h = html({ kind: "bottle" });
  for (const s of ["Maison Rivera", "Oud Noir", "Extrait de parfum", "50 ml", "Batch B-2612-014"]) assert.ok(h.includes(s), s);
  assert.ok(!h.includes("Ready "), "no bench dates on a bottle");
});

test("names are printed literally, never as markup", () => {
  const h = html({ kind: "bottle", batch: { ...batch, formulaName: `<b>Rose & "Oud"</b>` }, houseName: "A&B" });
  assert.ok(h.includes("&lt;b&gt;Rose &amp; &quot;Oud&quot;&lt;/b&gt;"));
  assert.ok(h.includes("A&amp;B"));
});

test("A4 holds 21 labels a sheet; the 22nd starts a new sheet", () => {
  const h = html({ copies: 22 });
  assert.equal(count(h, 'class="sheet"'), 2);
  assert.ok(h.includes("size: A4") && h.includes("63.5mm") && h.includes("38.1mm"));
});

test("a roll prints one 62 × 29 mm label a page, and long names are cut, not wrapped", () => {
  const h = html({ format: "roll-62x29", copies: 2 });
  assert.ok(h.includes("size: 62mm 29mm"));
  assert.equal(count(h, 'class="sheet"'), 0);
  assert.ok(h.includes("text-overflow: ellipsis") && h.includes("white-space: nowrap"));
});

test("the label format is a saved setting, validated on save", () => {
  assert.ok(/labelFormat: text\("label_format"\)\.notNull\(\)\.default\("a4-21"\)/.test(src("src", "db", "schema.ts")));
  assert.ok(src("src", "db", "queries.ts").includes('labelFormat: "a4-21"'));
  assert.ok(/labelFormat: formData\.has\("labelFormat"\) \? labelFormat\(/.test(src("src", "app", "actions", "index.ts")));
  assert.ok(src("src", "components", "SettingsClient.tsx").includes('name="labelFormat"'));
  assert.ok(/ADD COLUMN IF NOT EXISTS "label_format" text DEFAULT 'a4-21' NOT NULL/.test(src("scripts", "add-label-format-setting.sql")));
});

test("each batch prints labels, asking which label and copies; a deleted formula cannot be labelled", () => {
  const pc = src("src", "components", "ProductionClient.tsx");
  assert.ok(pc.includes("labelSheetHtml(") && pc.includes("openPrintWindow("));
  assert.ok(pc.includes("readyOn("), "the table and the label share one ready-on rule");
  assert.ok(/name="labelKind"/.test(pc) && /value="bench"/.test(pc) && /value="bottle"/.test(pc));
  assert.ok(/type="number"[^>]*min=\{1\}[^>]*max=\{500\}|min=\{1\}[^>]*max=\{500\}[^>]*type="number"/.test(pc), "copies field is bounded");
  assert.ok(pc.includes("The formula for this batch was deleted"), "disabled Label button says why");
  assert.match(pc, /<option value="bench">Bench \(built-in\)<\/option>\s*<option value="bottle">Bottle \(built-in\)<\/option>/, "built-in labels come first in the label select");
  assert.ok(src("src", "lib", "export.ts").includes("export function openPrintWindow("));
});
