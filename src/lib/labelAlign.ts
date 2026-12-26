/** Lining items up on a label: with the label, with each other, and by snapping while one is dragged. Pure, in label px. */
import type { ElementBox } from "./labelLayout";
import { moveTo, type LabelElement } from "./labelTemplate";

export type Rect = { x: number; y: number; w: number; h: number };
export type AlignHow = "left" | "center" | "right" | "top" | "middle" | "bottom";
export type AlignTo = "label" | "each";

/** 0, a half or 1 along the box: its near edge, its middle or its far edge. */
const PART: Record<AlignHow, number> = { left: 0, center: 0.5, right: 1, top: 0, middle: 0.5, bottom: 1 };
const isX = (how: AlignHow): how is "left" | "center" | "right" => how === "left" || how === "center" || how === "right";
const edge = (r: Rect, how: AlignHow) => (isX(how) ? r.x + r.w * PART[how] : r.y + r.h * PART[how]);

export function around(boxes: Rect[]): Rect {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}

type Placed = { elements: LabelElement[]; boxes: ElementBox[]; /** Inside the margins. */ area: Rect; pxPerMm: number };

/**
 * The chosen items lined up. It holds for every name the label prints: text
 * takes that alignment itself, so a longer name still starts, centres or ends
 * at the same place, and one item set to the label's top, middle or bottom is
 * kept there however tall the rest is.
 */
export function alignItems({ elements, boxes, area, pxPerMm }: Placed, ids: string[], how: AlignHow, to: AlignTo): LabelElement[] {
  const chosen = boxes.filter((b) => ids.includes(b.id));
  if (!chosen.length) return elements;
  const group = around(chosen);
  const target = edge(to === "label" ? area : group, how);
  return elements.map((el) => {
    const box = chosen.find((b) => b.id === el.id);
    if (!box) return el;
    const { xMm = 0, yMm = 0 } = el;
    if (isX(how)) {
      if (el.kind === "text") return moveTo({ ...el, align: how }, (target - edge(area, how)) / pxPerMm, yMm);
      return moveTo(el, xMm + (target - edge(box, how)) / pxPerMm, yMm);
    }
    if (to === "label" && chosen.length === 1) return { ...moveTo(el, xMm, 0), pinY: how };
    // Several items go to the label's top, middle or bottom as one group, not on top of each other.
    return moveTo(el, xMm, yMm + (target - edge(to === "label" ? group : box, how)) / pxPerMm);
  });
}

/** The same gap between each of three or more items; the outer two stay where they are. */
export function spaceEvenly({ elements, boxes, pxPerMm }: Placed, ids: string[], axis: "x" | "y"): LabelElement[] {
  const size = axis === "x" ? "w" : "h";
  const row = boxes.filter((b) => ids.includes(b.id)).sort((a, b) => a[axis] + a[size] / 2 - (b[axis] + b[size] / 2));
  if (row.length < 3) return elements;
  const last = row[row.length - 1];
  const gap = (last[axis] + last[size] - row[0][axis] - row.reduce((s, b) => s + b[size], 0)) / (row.length - 1);
  const by = new Map<string, number>();
  let at = row[0][axis];
  for (const b of row) {
    by.set(b.id, (at - b[axis]) / pxPerMm);
    at += b[size] + gap;
  }
  return elements.map((el) => {
    const d = by.get(el.id);
    if (d === undefined) return el;
    return moveTo(el, (el.xMm ?? 0) + (axis === "x" ? d : 0), (el.yMm ?? 0) + (axis === "y" ? d : 0));
  });
}

export type Guide = { axis: "x" | "y"; at: number };

/** While dragging: how much further to move so an edge or middle meets the label's or another item's, and the line to show. */
export function snapTo(moving: Rect, others: Rect[], area: Rect, within: number): { dx: number | null; dy: number | null; guides: Guide[] } {
  const guides: Guide[] = [];
  const nearest = (axis: "x" | "y") => {
    const size = axis === "x" ? "w" : "h";
    const parts = (r: Rect) => [0.5, 0, 1].map((p) => r[axis] + r[size] * p);
    let best: { d: number; at: number } | null = null;
    for (const at of [area, ...others].flatMap(parts))
      for (const p of parts(moving)) if (Math.abs(at - p) <= within && (!best || Math.abs(at - p) < Math.abs(best.d))) best = { d: at - p, at };
    if (best) guides.push({ axis, at: best.at });
    return best ? best.d : null;
  };
  return { dx: nearest("x"), dy: nearest("y"), guides };
}

/** The first two items printed over each other. A picture may sit behind text on purpose; an item left in its automatic place never overlaps. */
export function overlapping(elements: LabelElement[], boxes: ElementBox[]): [string, string] | null {
  // A line of text has room above and below its letters: only a real collision counts.
  const solid = boxes
    .filter((b) => b.h > 0 && elements.find((e) => e.id === b.id)?.kind !== "image")
    .map((b) => ({ ...b, y: b.y + b.h * 0.15, h: b.h * 0.7 }));
  for (const [i, a] of solid.entries())
    for (const b of solid.slice(i + 1)) if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) return [a.id, b.id];
  return null;
}
