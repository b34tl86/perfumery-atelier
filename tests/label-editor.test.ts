import assert from "node:assert/strict";
import test from "node:test";
import { NO_HISTORY, recordEdit, redo, undo } from "../src/lib/labelHistory";
import { nameChoices } from "../src/lib/labelNames";
import { fitSize, imageSheetHtml } from "../src/lib/labels";
import { starterTemplate, type LabelTemplate } from "../src/lib/labelTemplate";

test("undo takes back a run of typing at once, a deleted item on its own, and redo returns it", () => {
  const a = { id: "t", ...starterTemplate("T", "House") } as LabelTemplate;
  const margin = (marginMm: number) => ({ ...a, layout: { ...a.layout, marginMm } });
  const b = margin(4), c = margin(5);
  const d = { ...c, layout: { ...c.layout, elements: c.layout.elements.slice(1) } };
  let h = recordEdit(NO_HISTORY, a, b, Infinity);
  h = recordEdit(h, b, c, 100);
  assert.equal(h.past.length, 1, "quick edits are one step");
  h = recordEdit(h, c, d, 100);
  assert.equal(h.past.length, 2, "a delete is always its own step");
  const one = undo(h, d)!;
  assert.deepEqual(one.to.layout, c.layout);
  const two = undo(one.history, c)!;
  assert.deepEqual(two.to.layout, a.layout);
  assert.equal(undo(two.history, a), null);
  assert.deepEqual(redo(two.history, a)!.to.layout, c.layout);
  assert.equal(recordEdit(two.history, a, b, Infinity).future.length, 0, "a new edit ends redo");
});

test("internal names come from oils, formulas and batches", () => {
  const now = new Date("2026-12-26T10:00:00Z");
  const oil = (id: string, internalName: string | null, formulaId: string | null, deletedAt: Date | null = null) =>
    ({ id, name: `Bought ${id}`, internalName, formulaId, deletedAt, updatedAt: now, date: now, targetVolume: 50, concentratePercent: 20 });
  const formula = (id: string, name: string, deletedAt: Date | null = null) => ({ id, name, version: 1, parentId: null, concentration: 20, deletedAt });
  const names = nameChoices({
    oils: [oil("1", "Najm", "f1"), oil("2", null, null), oil("3", "Gone", null, now), oil("batch-b", "Layl", "f2")],
    formulas: [formula("f1", "Tonka Type"), formula("f2", "Oud Type"), formula("f3", "Plain"), formula("f4", "Old", now)],
    batches: [{ id: "b", code: "2026-10", date: "2026-12-01", formulaId: "f2", volumeMl: 100, concentration: 20 }],
    settings: { maturationDays: 14, macerationDays: 28, defaultTargetVolume: 50 },
    seesBatches: true,
  });
  const titles = (g: string) => names.filter((n) => n.group === g).map((n) => n.values.title);
  assert.deepEqual(titles("Inspired oils"), ["Layl", "Najm"], "named oils only");
  assert.deepEqual(titles("Formulas").sort(), ["Layl", "Najm"], "the linked oil's name; a formula without one is left out");
  assert.deepEqual(titles("Batches"), ["Layl"]);
  assert.ok(names.every((n) => n.label === n.values.title), "the list shows internal names only");
  assert.equal(names.find((n) => n.id === "oil:batch-b")!.values.code, "2026-10");
  const f = names.find((n) => n.id === "formula:f1")!.values;
  assert.deepEqual([f.code, f.made, f.ready, f.volume], ["", "", "", "50 ml"], "a formula has no batch to date");
});

test("a label too big for the paper shrinks, and a small one keeps its size", () => {
  assert.deepEqual(fitSize([50, 50], "a4-21").size.map((n) => Math.round(n * 10) / 10), [38.1, 38.1]);
  assert.deepEqual(fitSize([40, 30], "a4-21"), { size: [40, 30], scale: 1 });
  const own = imageSheetHtml({ format: "own", sizeMm: [50, 70], png: "blob:x", copies: 2 });
  assert.ok(own.includes("size: 50mm 70mm") && own.includes("width: 50mm; height: 70mm"));
  assert.ok(imageSheetHtml({ format: "a4-21", sizeMm: [40, 30], png: "blob:x", copies: 1 }).includes("width: 40mm; height: 30mm"));
});
