/**
 * Layout engine: a label template plus field values become positioned draw
 * operations in printer pixels. Pure: text is measured by an injected
 * function, so the same layout drives the preview, the printer and tests.
 */
import { code128, qrMatrix } from "./labelBitmap";
import { fillFields, type FieldKey } from "./labelFields";
import type { LabelTemplate, OrnamentEl } from "./labelTemplate";

export type FontSpec = { family: string; sizePx: number; letterSpacingPx: number; bold?: boolean; italic?: boolean };

/** The canvas font string, shared by measuring and drawing so both see the same glyphs. */
export const cssFont = (f: FontSpec) =>
  `${f.italic ? "italic " : ""}${f.bold ? "bold " : ""}${f.sizePx}px ${f.family === FALLBACK_FAMILY ? "ui-sans-serif, system-ui, sans-serif" : `"${f.family}"`}`;
/** Width in px, letter spacing included. */
export type Measure = (text: string, font: FontSpec) => number;
export type DrawOp =
  | { op: "text"; x: number; /** alphabetic baseline */ y: number; text: string; font: FontSpec; align: "left" | "center" | "right" }
  | { op: "image"; assetId: string; x: number; y: number; w: number; h: number; dither: boolean }
  | { op: "ornament"; style: OrnamentEl["style"]; x: number; y: number; w: number; strokePx: number }
  | { op: "qr" | "barcode"; content: string; x: number; y: number; /** width */ size: number };
export type LayoutIssue = { elementId: string; kind: "overflow" | "missing-image" | "missing-font" | "unknown-field" | "bad-code"; detail: string };

/** The band an element takes, top to bottom, in px: what a click in the preview selects. */
export type ElementBox = { id: string; y: number; h: number };

export const FALLBACK_FAMILY = "Atelier Label Sans";
const LINE = 1.15;
const BASELINE = 0.85;
const ORNAMENT_HEIGHT: Record<OrnamentEl["style"], number> = { line: 1, dots: 1, wave: 5, "double-wave": 8 };
/** A NIIMBOT print head is 48 mm wide and prints the middle of the label: the rest is cut. */
const HEAD_MM = 48;
/** Below 2 px a module, a code is too fine to scan. */
const MIN_MODULE_PX = 2;

function wrap(words: string[], font: FontSpec, maxW: number, measure: Measure): string[] {
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (!line || measure(next, font) <= maxW) line = next;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Why a QR/barcode can't be drawn or scanned, or null. Mirrors what qrMatrix/code128 accept. */
function codeProblem(kind: "qr" | "barcode", content: string, sizePx: number): string | null {
  if (!content) return "Nothing to encode";
  let modules: number;
  if (kind === "barcode") {
    if (!/^[\x20-\x7e]+$/.test(content)) return "Barcodes can only hold plain letters, digits and symbols (no accents)";
    modules = code128(content).length;
  } else {
    try {
      modules = qrMatrix(content).length;
    } catch {
      return "Too much text for a QR code";
    }
  }
  if (sizePx / modules >= MIN_MODULE_PX) return null;
  return `Too much in this ${kind === "qr" ? "QR code" : "barcode"} for its size — make it ${kind === "qr" ? "bigger" : "wider"} or shorten the content`;
}

export function layoutLabel(o: {
  template: LabelTemplate;
  values: Record<FieldKey, string>;
  measure: Measure;
  images: Record<string, { w: number; h: number }>;
  /** assetId → family */
  fonts: Record<string, string>;
}): { widthPx: number; heightPx: number; ops: DrawOp[]; issues: LayoutIssue[]; boxes: ElementBox[] } {
  const { paper, layout } = o.template;
  const pxPerMm = paper.dpi / 25.4;
  const widthPx = Math.round(paper.widthMm * pxPerMm);
  const heightPx = Math.round(paper.heightMm * pxPerMm);
  const margin = layout.marginMm * pxPerMm;
  // On a NIIMBOT label anything outside the head would be cut, so it is kept to the head's width.
  const marginX = paper.target === "niimbot" ? Math.max(margin, ((paper.widthMm - HEAD_MM) / 2) * pxPerMm) : margin;
  const innerH = heightPx - 2 * margin;
  const ops: DrawOp[] = [];
  const issues: LayoutIssue[] = [];
  const issue = (elementId: string, kind: LayoutIssue["kind"], detail: string) => issues.push({ elementId, kind, detail });
  // An image with no size (e.g. an SVG without width/height) can't be laid out: treat it as missing.
  const image = (assetId: string) => {
    const img = o.images[assetId];
    return img && img.w > 0 && img.h > 0 ? img : undefined;
  };

  // Stack area: the whole inner width, or right of a full-height picture and a 2 mm gutter.
  let areaX = marginX;
  let areaW = widthPx - 2 * marginX;
  if (layout.arrangement === "picture-left" && layout.pictureAssetId) {
    const img = image(layout.pictureAssetId);
    if (!img) issue("picture", "missing-image", layout.pictureAssetId);
    else {
      const w = innerH * (img.w / img.h);
      if (w + 2 * pxPerMm > areaW) issue("picture", "overflow", "wider than the label");
      ops.push({ op: "image", assetId: layout.pictureAssetId, x: marginX, y: margin, w, h: innerH, dither: true });
      areaX += w + 2 * pxPerMm;
      areaW -= w + 2 * pxPerMm;
    }
  }

  // Each element is laid out at y = 0, then shifted once the stack height is known.
  const blocks: { id: string; gap: number; h: number; ops: DrawOp[] }[] = [];
  const centred = (w: number) => areaX + (areaW - w) / 2;
  const tooWide = (id: string, w: number) => {
    if (w > areaW) issue(id, "overflow", "wider than the label");
  };

  // Canvas letter spacing also follows the last letter; that space is not part of the text's width.
  const textWidth: Measure = (t, f) => o.measure(t, f) - f.letterSpacingPx;

  for (const el of layout.elements) {
    const gap = el.gapMm * pxPerMm;
    const fill = (t: string) => {
      const r = fillFields(t, o.values);
      if (r.unknown.length) issue(el.id, "unknown-field", r.unknown.join(", "));
      return r.text;
    };

    if (el.kind === "text") {
      let family = FALLBACK_FAMILY;
      if (el.fontId && o.fonts[el.fontId]) family = o.fonts[el.fontId];
      else if (el.fontId) issue(el.id, "missing-font", el.fontId);
      let t = fill(el.text);
      if (el.caps) t = t.toLocaleUpperCase();
      const words = t.split(/\s+/).filter(Boolean);
      const minPt = Math.min(el.minSizePt, el.sizePt);
      let pt = el.sizePt;
      let font: FontSpec;
      let lines: string[];
      for (;;) {
        const sizePx = (pt * paper.dpi) / 72;
        font = { family, sizePx, letterSpacingPx: (el.letterSpacing / 100) * sizePx, bold: el.bold, italic: el.italic };
        lines = wrap(words, font, areaW, textWidth);
        if (lines.length <= el.maxLines && lines.every((l) => textWidth(l, font) <= areaW)) break;
        if (pt <= minPt) {
          // Every line is still drawn so the preview shows what doesn't fit; the issue blocks printing.
          issue(el.id, "overflow", `does not fit in ${el.maxLines} line${el.maxLines > 1 ? "s" : ""} at ${minPt} pt`);
          break;
        }
        pt = Math.max(minPt, pt - 0.5);
      }
      const lineH = LINE * font.sizePx;
      // The canvas aligns the text with its trailing space; the anchor moves to make up for it.
      const s = font.letterSpacingPx;
      const x = el.align === "left" ? areaX : el.align === "right" ? areaX + areaW + s : areaX + areaW / 2 + s / 2;
      const textOps: DrawOp[] = lines.map((l, i) => ({ op: "text", x, y: i * lineH + BASELINE * font.sizePx, text: l, font, align: el.align }));
      blocks.push({ id: el.id, gap, h: lines.length * lineH, ops: textOps });
    } else if (el.kind === "image") {
      const img = image(el.assetId);
      if (!img) {
        issue(el.id, "missing-image", el.assetId);
        blocks.push({ id: el.id, gap, h: 0, ops: [] });
        continue;
      }
      const w = el.widthMm * pxPerMm;
      const h = w * (img.h / img.w);
      tooWide(el.id, w);
      blocks.push({ id: el.id, gap, h, ops: [{ op: "image", assetId: el.assetId, x: centred(w), y: 0, w, h, dither: el.dither }] });
    } else if (el.kind === "ornament") {
      const w = el.widthMm * pxPerMm;
      const strokePx = el.strokeMm * pxPerMm;
      tooWide(el.id, w);
      blocks.push({ id: el.id, gap, h: ORNAMENT_HEIGHT[el.style] * strokePx, ops: [{ op: "ornament", style: el.style, x: centred(w), y: 0, w, strokePx }] });
    } else {
      const size = el.sizeMm * pxPerMm;
      tooWide(el.id, size);
      const h = el.kind === "qr" ? size : 0.35 * size;
      const content = fill(el.content);
      const bad = codeProblem(el.kind, content, size);
      if (bad) issue(el.id, "bad-code", bad);
      blocks.push({ id: el.id, gap, h, ops: bad ? [] : [{ op: el.kind, content, x: centred(size), y: 0, size }] });
    }
  }

  // Centre the stack (gaps included) vertically; a stack taller than the label starts at the top margin.
  const total = blocks.reduce((s, b) => s + b.gap + b.h, 0);
  let y = margin + Math.max(0, (innerH - total) / 2);
  let crossed = false;
  const boxes: ElementBox[] = [];
  for (const b of blocks) {
    y += b.gap;
    boxes.push({ id: b.id, y, h: b.h });
    for (const op of b.ops) ops.push({ ...op, y: op.y + y });
    y += b.h;
    if (!crossed && y > heightPx - margin + 1e-6) {
      crossed = true;
      issue(b.id, "overflow", "the label is too short for everything on it");
    }
  }
  return { widthPx, heightPx, ops, issues, boxes };
}
