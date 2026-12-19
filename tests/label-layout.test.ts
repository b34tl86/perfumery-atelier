import assert from "node:assert/strict";
import test from "node:test";
import { SAMPLE_VALUES } from "../src/lib/labelFields";
import { layoutLabel, type DrawOp, type Measure } from "../src/lib/labelLayout";
import { PAPER_PRESETS, starterTemplate, type LabelElement, type LabelTemplate, type TextEl } from "../src/lib/labelTemplate";

const measure: Measure = (t, f) => t.length * (f.sizePx * 0.6 + f.letterSpacingPx);
const mm = 300 / 25.4;
const paper = (key: string) => ({ ...PAPER_PRESETS.find((p) => p.key === key)!.paper });
const text = (id: string, t: string, extra: Partial<TextEl> = {}): TextEl => ({
  kind: "text", id, text: t, fontId: null, sizePt: 10, minSizePt: 10, letterSpacing: 0, caps: false, align: "center", maxLines: 1, gapMm: 0, ...extra,
});
const tpl = (elements: LabelElement[], o: Partial<LabelTemplate["layout"]> = {}, key = "m2-50x50"): LabelTemplate => ({
  id: "t", name: "T", paper: paper(key), layout: { arrangement: "column", pictureAssetId: null, marginMm: 3, elements, ...o },
});
const run = (template: LabelTemplate, values = SAMPLE_VALUES, images: Record<string, { w: number; h: number }> = {}, fonts: Record<string, string> = {}) =>
  layoutLabel({ template, values, measure, images, fonts });
const texts = (ops: DrawOp[]) => ops.filter((o): o is Extract<DrawOp, { op: "text" }> => o.op === "text");

test("units: 50 mm at 300 dpi is 591 px wide", () => {
  const r = run(tpl([]));
  assert.equal(r.widthPx, Math.round((50 * 300) / 25.4));
  assert.equal(r.widthPx, 591);
});

test("caps uppercase accented titles", () => {
  const r = run(tpl([text("title", "{title}", { caps: true })]));
  assert.equal(texts(r.ops)[0].text, "ÉCLAT DE FEMME");
});

test("long title wraps then shrinks, never overflows silently", () => {
  const title = "The Very Long Midnight Citrus Rose Oud X"; // 40 characters
  assert.equal(title.length, 40);
  const innerW = 591 - 2 * 3 * mm;
  for (const minSizePt of [6, 12]) {
    const r = run(tpl([text("title", "{title}", { sizePt: 22, minSizePt, maxLines: 2 })], {}, "m2-50x30"), { ...SAMPLE_VALUES, title });
    const ops = texts(r.ops);
    const overflow = r.issues.some((i) => i.elementId === "title" && i.kind === "overflow");
    assert.ok(overflow || ops[0].font.sizePx < (22 * 300) / 72, "either shrinks to fit or is flagged");
    for (const o of ops) assert.ok(measure(o.text, o.font) <= innerW + 1e-9, `"${o.text}" is drawn past the edge`);
    if (minSizePt === 6) assert.ok(!overflow && ops.length === 2, "6 pt fits on two lines");
    else assert.ok(overflow && ops.length > 2, "12 pt cannot fit 40 characters in two lines; every line is still shown");
  }
});

test("overflowing text is still laid out at its minimum size, and flagged", () => {
  const word = "W".repeat(40);
  const r = run(tpl([text("t", `${word} a b`, { sizePt: 12, minSizePt: 10, maxLines: 1, align: "left" })]));
  const ops = texts(r.ops);
  assert.deepEqual(r.issues.map((i) => [i.elementId, i.kind]), [["t", "overflow"]]);
  assert.deepEqual(ops.map((o) => o.text), [word, "a b"]);
  for (const o of ops) assert.deepEqual([o.x, o.font.sizePx], [3 * mm, (10 * 300) / 72]);
  assert.ok(ops[1].y > ops[0].y);
});

test("stack is vertically centred", () => {
  const s = starterTemplate("Square");
  const r = run({ id: "t", ...s });
  const first = s.layout.elements[0] as TextEl;
  const ops = texts(r.ops);
  const firstOp = ops[0];
  const lastOp = ops[ops.length - 1];
  // Every gap (the first included) is space above its element and is part of the centred stack.
  const top = firstOp.y - 0.85 * firstOp.font.sizePx - first.gapMm * mm;
  const bottom = r.heightPx - (lastOp.y - 0.85 * lastOp.font.sizePx + 1.15 * lastOp.font.sizePx);
  assert.ok(Math.abs(top - bottom) <= 1, `top ${top} vs bottom ${bottom}`);
  assert.deepEqual(r.issues, []);
});

test("picture-left puts text right of the picture", () => {
  const r = run(tpl([text("a", "{house}", { align: "left", sizePt: 6, minSizePt: 6 }), text("b", "{volume}", { align: "left", sizePt: 6, minSizePt: 6 })], { arrangement: "picture-left", pictureAssetId: "pic" }), SAMPLE_VALUES, { pic: { w: 100, h: 200 } });
  const pic = r.ops.find((o) => o.op === "image")!;
  assert.ok(pic && pic.op === "image");
  assert.equal(pic.h, r.heightPx - 2 * 3 * mm);
  const ops = texts(r.ops);
  assert.equal(ops.length, 2);
  assert.deepEqual(r.issues, []);
  for (const o of ops) assert.ok(o.x >= pic.x + pic.w + 2 * mm - 1e-9);
});

test("missing image and font are reported, not thrown", () => {
  const r = run(tpl([{ kind: "image", id: "logo", assetId: "gone", widthMm: 10, dither: true, gapMm: 0 }, text("t", "Hi", { fontId: "gone-font" })], { arrangement: "picture-left", pictureAssetId: "gone-pic" }));
  assert.deepEqual(r.issues.map((i) => [i.elementId, i.kind]), [["picture", "missing-image"], ["logo", "missing-image"], ["t", "missing-font"]]);
  assert.ok(!r.ops.some((o) => o.op === "image"));
  assert.equal(texts(r.ops)[0].font.family, "Atelier Label Sans");
});

test("unknown fields are reported", () => {
  const r = run(tpl([text("t", "{nope} {title} {nope}", { sizePt: 6, minSizePt: 6, maxLines: 3 })]));
  assert.deepEqual(r.issues, [{ elementId: "t", kind: "unknown-field", detail: "nope" }]);
});

test("a stack taller than the label is flagged on the element that crosses the bottom", () => {
  const els = ["a", "b", "c", "d"].map((id) => text(id, "X", { sizePt: 20, minSizePt: 20, gapMm: 1 }));
  const r = run(tpl(els, {}, "m2-40x30"));
  assert.deepEqual(r.issues.map((i) => [i.elementId, i.kind]), [["c", "overflow"]]);
});

test("an image or picture with zero size is missing, and every op stays finite", () => {
  const els: LabelElement[] = [{ kind: "image", id: "logo", assetId: "flat", widthMm: 10, dither: true, gapMm: 1 }, text("t", "Hi")];
  const r = run(tpl(els, { arrangement: "picture-left", pictureAssetId: "nil" }), SAMPLE_VALUES, { flat: { w: 0, h: 0 }, nil: { w: 40, h: 0 } });
  assert.deepEqual(r.issues.map((i) => [i.elementId, i.kind]), [["picture", "missing-image"], ["logo", "missing-image"]]);
  assert.ok(!r.ops.some((o) => o.op === "image"));
  for (const o of r.ops) assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y), JSON.stringify(o));
});

test("a picture wider than the label is flagged", () => {
  const r = run(tpl([], { arrangement: "picture-left", pictureAssetId: "wide" }, "m2-50x30"), SAMPLE_VALUES, { wide: { w: 200, h: 100 } });
  assert.deepEqual(r.issues.map((i) => [i.elementId, i.kind]), [["picture", "overflow"]]);
});

test("ornament, QR and barcode boxes stack with their gaps, centred", () => {
  const els: LabelElement[] = [
    { kind: "ornament", id: "o", style: "wave", widthMm: 18, strokeMm: 0.5, gapMm: 1 },
    { kind: "qr", id: "q", content: "{code}", sizeMm: 10, gapMm: 2 },
    { kind: "barcode", id: "b", content: "{code}", sizeMm: 20, gapMm: 3 },
  ];
  const r = run(tpl(els));
  assert.deepEqual(r.issues, []);
  const [o, q, b] = r.ops;
  assert.ok(o.op === "ornament" && q.op === "qr" && b.op === "barcode");
  assert.equal(q.content, "2026-10");
  const near = (a: number, e: number) => assert.ok(Math.abs(a - e) < 1e-9, `${a} vs ${e}`);
  near(o.strokePx, 0.5 * mm);
  near(q.y, o.y + 5 * 0.5 * mm + 2 * mm);
  near(b.y, q.y + 10 * mm + 3 * mm);
  near(o.x, (r.widthPx - o.w) / 2);
  near(q.x, (r.widthPx - q.size) / 2);
  near(b.x, (r.widthPx - b.size) / 2);
  near(o.y - 1 * mm, r.heightPx - (b.y + 0.35 * 20 * mm));
});

test("picture-left without a picture lays out as a column", () => {
  const els = [text("a", "{house}", { sizePt: 6, minSizePt: 6 })];
  assert.deepEqual(run(tpl(els, { arrangement: "picture-left", pictureAssetId: null })), run(tpl(els)));
});

test("codes that can't be encoded are flagged and draw nothing, keeping their box", () => {
  const els: LabelElement[] = [
    { kind: "barcode", id: "b", content: "Rosé", sizeMm: 20, gapMm: 0 },
    { kind: "qr", id: "q", content: "x".repeat(5000), sizeMm: 10, gapMm: 0 },
  ];
  const r = run(tpl(els));
  assert.deepEqual(r.issues.filter((i) => i.kind === "bad-code").map((i) => i.elementId), ["b", "q"]);
  assert.equal(r.ops.length, 0);
  const ok = run(tpl([{ kind: "barcode", id: "b", content: "ABC-1", sizeMm: 20, gapMm: 0 }]));
  assert.equal(ok.issues.length, 0);
  assert.equal(ok.ops.length, 1);
  assert.equal(run(tpl([{ kind: "barcode", id: "b", content: "", sizeMm: 20, gapMm: 0 }])).issues[0].kind, "bad-code");
});
