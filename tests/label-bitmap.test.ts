import assert from "node:assert/strict";
import test from "node:test";
import { PATTERNS, code128, dpiMismatch, headCrop, paperMismatch, qrMatrix, toMono } from "../src/lib/labelBitmap";
import { PAPER_PRESETS } from "../src/lib/labelTemplate";

const paper = PAPER_PRESETS.find((p) => p.key === "m2-50x50")!.paper;

test("threshold: 128 and above is white", () => {
  assert.deepEqual([...toMono(new Uint8ClampedArray([0, 127, 128, 255]), 4, 1, "threshold")], [1, 1, 0, 0]);
});

test("dither: flat 50% gray is about half black, input untouched", () => {
  const gray = new Uint8ClampedArray(64).fill(128);
  const out = toMono(gray, 8, 8, "dither");
  const black = out.reduce((a, b) => a + b, 0);
  assert.ok(black >= 24 && black <= 40, `black=${black}`);
  assert.ok(gray.every((v) => v === 128));
});

test("headCrop centres when wider than the head", () => {
  assert.deepEqual(headCrop(591, 567), { x: 12, width: 567 });
  assert.deepEqual(headCrop(472, 567), { x: 0, width: 472 });
});

test("paperMismatch names both sizes within 1 mm tolerance", () => {
  assert.equal(paperMismatch(paper, { widthMm: 50, heightMm: 30 }), "Loaded roll is 50 × 30 mm; this template is 50 × 50 mm.");
  assert.equal(paperMismatch(paper, null), null);
  assert.equal(paperMismatch(paper, { widthMm: 50.5, heightMm: 49.5 }), null);
  assert.equal(paperMismatch(paper, { widthMm: 50 }), null);
  assert.ok(paperMismatch(paper, { heightMm: 30 })?.includes("30"));
});

test("qrMatrix is square, at least version 1", () => {
  const m = qrMatrix("2026-10");
  assert.ok(m.length >= 21);
  assert.ok(m.every((r) => r.length === m.length));
});

test("code128 B: quiet zones, known encoding, rejects non-ASCII", () => {
  const m = code128("2026-10");
  assert.ok(m.slice(0, 10).every((v) => !v) && m[10] === true);
  assert.ok(m.slice(-10).every((v) => !v) && m[m.length - 11] === true);
  // 10 + 11*(start + 7 chars + checksum) + 13 stop + 10
  assert.equal(m.length, 10 + 11 * 9 + 13 + 10);
  // "A": start B 11010010000, 'A'(33) 10100011000? checked via checksum: (104+33)%103=34
  const bits = (s: string) => [...s].map((c) => c === "1");
  assert.deepEqual(code128("A").slice(10, 21), bits("11010010000"));
  assert.throws(() => code128("é"));
});

test("code128 pattern table: 106 patterns of 11 modules, stop of 13, all distinct", () => {
  assert.equal(PATTERNS.length, 107);
  const sum = (p: string) => [...p].reduce((a, d) => a + Number(d), 0);
  PATTERNS.slice(0, 106).forEach((p, i) => assert.equal(sum(p), 11, `pattern ${i}`));
  assert.equal(sum(PATTERNS[106]), 13);
  assert.equal(new Set(PATTERNS).size, 107);
  const bits = (s: string) => [...s].map((c) => c === "1");
  assert.deepEqual(code128("A").slice(21, 32), bits("10100011000"));
});

test("dpiMismatch warns when the template and the printer differ in dpi", () => {
  assert.equal(dpiMismatch({ ...paper, dpi: 203 }, 300), "This template is 203 dpi; your printer prints at 300 dpi, so it will come out smaller.");
  assert.equal(dpiMismatch({ ...paper, dpi: 300 }, 203), "This template is 300 dpi; your printer prints at 203 dpi, so it will come out larger.");
  assert.equal(dpiMismatch({ ...paper, dpi: 300 }, 300), null);
  assert.equal(dpiMismatch(paper, undefined), null, "a printer that does not say is not warned about");
});
