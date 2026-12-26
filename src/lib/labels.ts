/**
 * Batch labels, drawn as a self-contained page for the browser's own print
 * dialog, the same way the PDF export works. Pure: no React, Next or database,
 * so every label can be checked as text.
 */

import { attrUrl, cssUrl, PRINT_AFTER_FONT_SCRIPT } from "./brandAssets";

export type LabelFormat = "a4-21" | "roll-62x29";

export const LABEL_FORMATS: { key: LabelFormat; label: string }[] = [
  { key: "a4-21", label: "A4 sheet, 21 labels (63.5 × 38.1 mm)" },
  { key: "roll-62x29", label: "Thermal roll, 62 × 29 mm" },
];

/** A stored value that is not a known format prints on A4. */
export const labelFormat = (value: unknown): LabelFormat =>
  LABEL_FORMATS.some((f) => f.key === value) ? (value as LabelFormat) : "a4-21";

export type LabelKind = "bench" | "bottle";

export type LabelBatch = {
  code: string;
  date: string;
  volumeMl: number;
  concentration: number;
  formulaName: string;
  formulaVersion: number;
};

/** The day a batch is ready: it rests, then macerates. Calendar days, so UTC. */
export function readyOn(date: string, maturationDays: number, macerationDays: number): string {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + maturationDays + macerationDays);
  return d.toISOString().slice(0, 10);
}

/** The name a bottle carries for its strength, from percent of compound in the product. */
export function strengthName(concentration: number): string {
  if (concentration >= 20) return "Extrait de parfum";
  if (concentration >= 15) return "Eau de parfum";
  if (concentration >= 5) return "Eau de toilette";
  return "Eau de cologne";
}

/** Labels on one A4 sheet: 3 across, 7 down. */
export const PER_SHEET = 21;

/** Whole copies from 1 to 500; blank or not a number is 1. */
export function clampCopies(value: unknown): number {
  const n = typeof value === "number" ? value : value === "" || value == null ? NaN : Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.min(500, Math.max(1, Math.round(n)));
}

/** Where on a part-used A4 sheet the first label goes, 1 to 21; anything else is 1. */
export const clampStart = (value: unknown): number => Math.min(PER_SHEET, clampCopies(value));

/** One label's size on each format, millimetres. */
export const LABEL_SIZE_MM: Record<LabelFormat, [number, number]> = { "a4-21": [63.5, 38.1], "roll-62x29": [62, 29] };

/** Where a drawn label can go through the browser: a stocked paper, or a page of its own size for a PDF or another printer. */
export type SheetFormat = LabelFormat | "own";

/** A label's printed size on a paper: its own, or shrunk to fit. Never enlarged. */
export function fitSize([w, h]: [number, number], format: SheetFormat): { size: [number, number]; scale: number } {
  if (format === "own") return { size: [w, h], scale: 1 };
  const [W, H] = LABEL_SIZE_MM[format];
  const scale = Math.min(1, W / w, H / h);
  return { size: [w * scale, h * scale], scale };
}

/** How much larger than life the on-screen preview is. */
export const PREVIEW_ZOOM = 1.3;

const esc = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const num = (n: number) => String(Math.round(n * 10) / 10);

/** A4 labels grouped into sheets of 21, after the positions already used; roll labels one after another. */
const sheets = (format: SheetFormat, printed: string[], startAt = 1) => {
  if (format !== "a4-21") return printed.join("");
  const labels = [...Array(clampStart(startAt) - 1).fill('<div class="label used"></div>'), ...printed];
  return Array.from({ length: Math.ceil(labels.length / PER_SHEET) }, (_, s) =>
    `<section class="sheet">${labels.slice(s * PER_SHEET, (s + 1) * PER_SHEET).join("")}</section>`,
  ).join("");
};

// Avery L7160 geometry: 15.15 mm top, 7.21 mm sides, 2.54 mm between columns.
const pageCss = (format: SheetFormat, [w, h]: [number, number] = LABEL_SIZE_MM["roll-62x29"]) =>
  format === "a4-21"
    ? `@page { size: A4; margin: 0; }
  .sheet { width: 210mm; height: 297mm; padding: 15.15mm 7.21mm 0; box-sizing: border-box;
           display: grid; grid-template-columns: repeat(3, 63.5mm); grid-auto-rows: 38.1mm;
           column-gap: 2.54mm; break-after: page; }
  .sheet:last-child { break-after: auto; }
  .label { width: 63.5mm; height: 38.1mm; padding: 3mm 4mm; }`
    : `@page { size: ${w}mm ${h}mm; margin: 0; }
  .label { width: ${w}mm; height: ${h}mm; padding: 2mm; }
  .label + .label { break-before: page; }`;

const PRINT_ON_LOAD = `<script>window.addEventListener("load", () => { window.focus(); window.print(); });<\/script>`;

export function labelSheetHtml(o: {
  format: LabelFormat;
  kind: LabelKind;
  batch: LabelBatch;
  readyOn: string;
  houseName: string;
  copies: number;
  /** First label's place on the A4 sheet. */
  startAt?: number;
  /** One label for the screen: larger, and it never prints itself. */
  preview?: boolean;
  /** The brand font, as a URL the print window can load. Absent keeps the system font. */
  fontUrl?: string;
}): string {
  const b = o.batch;
  const copies = clampCopies(o.copies);
  const name = esc(b.formulaName);

  const label = (i: number) =>
    o.kind === "bench"
      ? `<div class="label" data-kind="bench">
  <div class="l name">${name} v${b.formulaVersion}</div>
  <div class="l code">${esc(b.code)}</div>
  <div class="l">Made ${esc(b.date)}</div>
  <div class="l">Ready ${esc(o.readyOn)}</div>
  <div class="l row"><span>${num(b.volumeMl)} ml · ${num(b.concentration)}%</span><span>${i} of ${copies}</span></div>
</div>`
      : `<div class="label" data-kind="bottle">
  <div class="l house">${esc(o.houseName)}</div>
  <div class="l product">${name}</div>
  <div class="l">${strengthName(b.concentration)}</div>
  <div class="l">${num(b.volumeMl)} ml</div>
  <div class="l batch">Batch ${esc(b.code)}</div>
</div>`;

  const body = o.preview ? label(1) : sheets(o.format, Array.from({ length: copies }, (_, k) => label(k + 1)), o.startAt);

  return `<!doctype html><html><head><meta charset="utf-8"><title>Labels ${esc(b.code)}</title>
<style>
  ${pageCss(o.format)}
  * { margin: 0; }
  body { font: 7pt -apple-system, "Segoe UI", system-ui, sans-serif; color: #000; background: #fff; }
  .label { box-sizing: border-box; overflow: hidden; display: flex; flex-direction: column; justify-content: center; gap: 0.6mm; }
  .l { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.2; }
  .name { font-weight: 700; font-size: 8.5pt; }
  .code { font-family: ui-monospace, monospace; }
  .row { display: flex; justify-content: space-between; gap: 2mm; }
  [data-kind="bottle"] { align-items: center; text-align: center; }
  [data-kind="bottle"] .l { max-width: 100%; }
  .house { font-size: 6pt; font-variant: small-caps; letter-spacing: 0.08em; }
  .product { font-size: 11pt; font-weight: 700; }
  .batch { font-size: 5.5pt; }${o.preview ? `\n  body { zoom: ${PREVIEW_ZOOM}; overflow: hidden; }` : ""}${
    o.fontUrl
      ? `\n  @font-face { font-family: "Atelier Print"; src: url("${cssUrl(o.fontUrl)}"); }\n  body { font-family: "Atelier Print", -apple-system, "Segoe UI", system-ui, sans-serif; }`
      : ""
  }
</style></head><body>
${body}
${o.preview ? "" : o.fontUrl ? PRINT_AFTER_FONT_SCRIPT : PRINT_ON_LOAD}
</body></html>`;
}

/**
 * A designed label, drawn once as a picture, repeated on the same sheet or
 * roll geometry as the built-in labels. `png` is the picture's URL: a blob URL
 * keeps 500 copies from repeating the image's bytes 500 times.
 */
export function imageSheetHtml(o: { format: SheetFormat; /** The label's designed size, mm; absent, it fills the paper. */ sizeMm?: [number, number]; png: string; copies: number; startAt?: number }): string {
  const copies = clampCopies(o.copies);
  const [w, h] = o.sizeMm ? fitSize(o.sizeMm, o.format).size.map((n) => `${Math.round(n * 100) / 100}mm`) : ["100%", "100%"];
  const label = `<div class="label"><img src="${attrUrl(o.png)}" alt=""></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>Labels</title>
<style>
  ${pageCss(o.format, o.format === "own" ? o.sizeMm : undefined)}
  * { margin: 0; }
  body { background: #fff; }
  .label { box-sizing: border-box; overflow: hidden; padding: 0; display: flex; align-items: center; justify-content: center; }
  .label img { display: block; width: ${w}; height: ${h}; object-fit: contain; }
</style></head><body>
${sheets(o.format, Array(copies).fill(label), o.startAt)}
${PRINT_ON_LOAD}
</body></html>`;
}
