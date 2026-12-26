import assert from "node:assert/strict";
import test from "node:test";
import { alignItems, overlapping, snapTo, spaceEvenly } from "../src/lib/labelAlign";
import { SAMPLE_VALUES } from "../src/lib/labelFields";
import { layoutLabel, type Measure } from "../src/lib/labelLayout";
import { PAPER_PRESETS, parseLayout, type LabelElement, type LabelTemplate, type Moved, type TextEl } from "../src/lib/labelTemplate";

const measure: Measure = (t, f) => t.length * (f.sizePx * 0.6 + f.letterSpacingPx);
const pxPerMm = 300 / 25.4;
const text = (id: string, t: string, extra: Partial<TextEl> & Moved = {}): LabelElement => ({
  kind: "text", id, text: t, fontId: null, sizePt: 10, minSizePt: 10, letterSpacing: 0, caps: false, align: "center", maxLines: 3, gapMm: 1, ...extra,
});
const line: LabelElement = { kind: "ornament", id: "o", style: "line", widthMm: 18, strokeMm: 0.5, gapMm: 1 };
const lay = (elements: LabelElement[], title = "Najm") => {
  const template: LabelTemplate = { id: "t", name: "T", paper: { ...PAPER_PRESETS.find((p) => p.key === "m2-50x50")!.paper }, layout: { arrangement: "column", pictureAssetId: null, marginMm: 3, elements } };
  const r = layoutLabel({ template, values: { ...SAMPLE_VALUES, title }, measure, images: {}, fonts: {} });
  return { ...r, elements, pxPerMm, at: (id: string) => r.boxes.find((b) => b.id === id)! };
};
/** Positions are kept to a tenth of a millimetre. */
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) <= 0.06 * pxPerMm, `${what}: ${a} is not ${b}`);
const items = [text("a", "{title}"), line, text("b", "50 ml")];

test("an item set to a side of the label stays there for a longer name", () => {
  for (const how of ["left", "center", "right", "top", "middle", "bottom"] as const)
    for (const id of ["a", "o", "b"]) {
      const next = alignItems(lay(items), [id], how, "label");
      for (const title of ["Najm", "Montale Arabian Tonka Type Formula Extra"]) {
        const l = lay(next, title), b = l.at(id), { area } = l;
        const [got, want] = {
          left: [b.x, area.x], center: [b.x + b.w / 2, area.x + area.w / 2], right: [b.x + b.w, area.x + area.w],
          top: [b.y, area.y], middle: [b.y + b.h / 2, area.y + area.h / 2], bottom: [b.y + b.h, area.y + area.h],
        }[how];
        near(got, want, `${id} ${how} ${title}`);
        assert.deepEqual(l.issues.filter((i) => i.detail === "moved past the edge"), []);
      }
      assert.deepEqual(parseLayout({ arrangement: "column", pictureAssetId: null, marginMm: 3, elements: next }).elements.length, 3, "it can be saved");
    }
});

test("items line up with each other, and several go to the label's side as one group", () => {
  const start = lay(items.map((e) => (e.id === "b" ? { ...e, xMm: 6 } : e)));
  const right = Math.max(start.at("a").x + start.at("a").w, start.at("b").x + start.at("b").w);
  const l = lay(alignItems(start, ["a", "b"], "right", "each"));
  for (const id of ["a", "b"]) near(l.at(id).x + l.at(id).w, right, id);
  assert.deepEqual(l.at("o"), start.at("o"), "the rest stay");
  const low = lay(alignItems(start, ["a", "b"], "bottom", "label"));
  near(low.at("b").y + low.at("b").h, low.area.y + low.area.h, "lowest at the bottom");
  near(low.at("b").y - low.at("a").y, start.at("b").y - start.at("a").y, "their distance is kept");
});

test("three items are spaced evenly between the outer two", () => {
  const start = lay(items.map((e) => (e.id === "b" ? { ...e, yMm: 10 } : e)));
  const l = lay(spaceEvenly(start, ["a", "o", "b"], "y"));
  const [a, o, b] = ["a", "o", "b"].map(l.at);
  near(o.y - a.y - a.h, b.y - o.y - o.h, "equal gaps");
  assert.deepEqual([a.y, b.y], [start.at("a").y, start.at("b").y]);
  assert.equal(spaceEvenly(start, ["a", "b"], "y"), start.elements, "two have nothing to space");
});

test("dragging catches on the label's middle and on other items, only when close", () => {
  const area = { x: 0, y: 0, w: 100, h: 100 };
  const close = snapTo({ x: 42, y: 71, w: 20, h: 10 }, [{ x: 0, y: 73, w: 5, h: 100 }], area, 4);
  assert.deepEqual([close.dx, close.dy], [-2, 2]);
  assert.deepEqual(close.guides, [{ axis: "x", at: 50 }, { axis: "y", at: 73 }]);
  assert.deepEqual(snapTo({ x: 20, y: 62, w: 20, h: 10 }, [], area, 4), { dx: null, dy: null, guides: [] });
});

test("only a real collision is called an overlap", () => {
  assert.equal(overlapping(items, lay(items).boxes), null);
  const over = items.map((e) => (e.id === "b" ? { ...e, yMm: -5.5 } : e));
  assert.deepEqual(overlapping(over, lay(over).boxes), ["a", "b"]);
});
