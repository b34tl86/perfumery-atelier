import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { PAPER_PRESETS, parseLayout, parsePaper, starterTemplate } from "../src/lib/labelTemplate";

const src = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8").replace(/\r\n/g, "\n");

test("M2 presets are 300 dpi, top-fed and NIIMBOT-targeted", () => {
  const m2 = PAPER_PRESETS.filter((p) => p.key.startsWith("m2-"));
  assert.deepEqual(m2.map((p) => p.key), ["m2-50x30", "m2-50x50", "m2-50x70", "m2-40x30", "m2-40x40", "m2-40x60"]);
  for (const p of m2) assert.deepEqual([p.paper.dpi, p.paper.direction, p.paper.target], [300, "top", "niimbot"]);
  assert.deepEqual(PAPER_PRESETS.find((p) => p.key === "a4-21")!.paper.widthMm, 63.5);
});

test("starter template reproduces reference label 1", () => {
  const t = starterTemplate("Square");
  assert.equal(t.paper.preset, "m2-50x50");
  assert.deepEqual(t.layout.elements.map((e) => (e.kind === "text" ? e.text : e.kind)), ["{house}", "{title}", "ornament", "{strength}", "{volume} | {floz}"]);
});

test("parseLayout rejects junk and over-long element lists", () => {
  assert.throws(() => parseLayout({ arrangement: "grid" }));
  assert.throws(() => parseLayout({ ...starterTemplate("x").layout, elements: Array(31).fill(starterTemplate("x").layout.elements[0]) }));
  assert.deepEqual(parseLayout(starterTemplate("x").layout), starterTemplate("x").layout);
});

test("parsePaper keeps sizes within 5 to 200 mm", () => {
  assert.throws(() => parsePaper({ ...PAPER_PRESETS[0].paper, widthMm: 2 }));
});

test("SQL script is idempotent and backups include the new tables", () => {
  const sql = src("scripts", "add-label-designer.sql");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS "label_templates"/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS "brand_assets"/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS "print_font_id"/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS "print_logo_id"/);
  assert.match(src("src", "lib", "backup.ts"), /name: "labelTemplates"[\s\S]*name: "brandAssets"/);
});
