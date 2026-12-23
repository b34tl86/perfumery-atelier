import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { alignAllText, PAPER_PRESETS, parseLayout, parsePaper, sharedTextAlign, starterTemplate } from "../src/lib/labelTemplate";

const src = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8").replace(/\r\n/g, "\n");

test("M2 presets are 300 dpi, top-fed and NIIMBOT-targeted", () => {
  const m2 = PAPER_PRESETS.filter((p) => p.key.startsWith("m2-"));
  assert.deepEqual(m2.map((p) => p.key), ["m2-50x30", "m2-50x50", "m2-50x70", "m2-40x30", "m2-40x40", "m2-40x60"]);
  for (const p of m2) assert.deepEqual([p.paper.dpi, p.paper.direction, p.paper.target], [300, "top", "niimbot"]);
  assert.deepEqual(PAPER_PRESETS.find((p) => p.key === "a4-21")!.paper.widthMm, 63.5);
});

test("starter template reproduces reference label 1", () => {
  const t = starterTemplate("Square", "Maison Rivera Perfumery");
  assert.equal(t.paper.preset, "m2-50x50");
  assert.deepEqual(t.layout.elements.map((e) => (e.kind === "text" ? e.text : e.kind)), ["Maison Rivera Perfumery", "{title}", "ornament", "{strength}", "{volume} | {floz}"]);
});

test("the starter prints the perfume's name once: the maison name as typed, or no line without one", () => {
  const printed = (t: ReturnType<typeof starterTemplate>) => t.layout.elements.flatMap((e) => (e.kind === "text" ? [e.text] : []));
  assert.equal(printed(starterTemplate("x", "Maison")).filter((t) => /\{(house|title)\}/.test(t)).length, 1);
  assert.equal(printed(starterTemplate("x", " "))[0], "{title}");
});

test("parseLayout rejects junk and over-long element lists", () => {
  assert.throws(() => parseLayout({ arrangement: "grid" }));
  assert.throws(() => parseLayout({ ...starterTemplate("x", "Maison Rivera Perfumery").layout, elements: Array(31).fill(starterTemplate("x", "Maison Rivera Perfumery").layout.elements[0]) }));
  assert.deepEqual(parseLayout(starterTemplate("x", "Maison Rivera Perfumery").layout), starterTemplate("x", "Maison Rivera Perfumery").layout);
});

test("parsePaper keeps sizes within 5 to 200 mm", () => {
  assert.throws(() => parsePaper({ ...PAPER_PRESETS[0].paper, widthMm: 2 }));
});

test("sizes are bounded, so a crafted value can't make the shrink loop spin", () => {
  const layout = starterTemplate("x", "Maison Rivera Perfumery").layout;
  const text = layout.elements[0];
  const ornament = layout.elements[2];
  for (const over of [{ sizePt: 1e9 }, { minSizePt: 1e9 }, { gapMm: 1e9 }]) {
    assert.throws(() => parseLayout({ ...layout, elements: [{ ...text, ...over }] }), JSON.stringify(over));
  }
  for (const over of [{ widthMm: 1e9 }, { strokeMm: 1e9 }]) {
    assert.throws(() => parseLayout({ ...layout, elements: [{ ...ornament, ...over }] }), JSON.stringify(over));
  }
  assert.throws(() => parseLayout({ ...layout, elements: [{ kind: "image", id: "i", assetId: "a", widthMm: 1e9, dither: true, gapMm: 0 }] }));
  assert.throws(() => parseLayout({ ...layout, elements: [{ kind: "qr", id: "q", content: "x", sizeMm: 1e9, gapMm: 0 }] }));
  assert.throws(() => parseLayout({ ...layout, marginMm: 1e9 }));
  assert.doesNotThrow(() => parseLayout({ ...layout, elements: [{ ...text, sizePt: 96, minSizePt: 96 }] }));
});

test("an uploaded asset's name is capped at 80 characters", () => {
  const action = src("src", "app", "actions", "labels.ts");
  assert.match(action, /const name = \(String\(formData\.get\("name"\) \?\? ""\)\.trim\(\) \|\| file\.name\.replace\([^\n]*\)\)\.slice\(0, 80\);/);
});

test("SQL script is idempotent and backups include the new tables", () => {
  const sql = src("scripts", "add-label-designer.sql");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS "label_templates"/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS "brand_assets"/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS "print_font_id"/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS "print_logo_id"/);
  assert.match(src("src", "lib", "backup.ts"), /name: "labelTemplates"[\s\S]*name: "brandAssets"/);
});

test("one control aligns every text line and reads back mixed", () => {
  const { layout } = starterTemplate("x", "Maison Rivera Perfumery");
  assert.equal(sharedTextAlign(layout.elements), "center");
  const left = alignAllText(layout.elements, "left");
  assert.equal(sharedTextAlign(left), "left");
  assert.deepEqual(left.filter((e) => e.kind !== "text"), layout.elements.filter((e) => e.kind !== "text"), "other elements are untouched");
  const mixed = left.map((e, i) => (i === 0 && e.kind === "text" ? { ...e, align: "right" as const } : e));
  assert.equal(sharedTextAlign(mixed), null);
  assert.equal(sharedTextAlign(layout.elements.filter((e) => e.kind !== "text")), null);
});
