import assert from "node:assert/strict";
import test from "node:test";
import { fillFields, labelValues, resolveTitle, SAMPLE_VALUES } from "../src/lib/labelFields";

type Oil = Parameters<typeof resolveTitle>[0]["oils"][number];
const oil = (o: Partial<Oil>): Oil => ({ id: "o", name: "Oil", formulaId: null, internalName: null, deletedAt: null, updatedAt: new Date("2026-01-01"), ...o });
const v1 = { id: "f1", name: "Tonka Type Formula", parentId: null };
const v2 = { id: "f2", name: "Tonka Type Formula", parentId: "f1" };
const formulas = [v1, v2];

test("the batch's own oil name wins", () => {
  assert.deepEqual(resolveTitle({ batchId: "b1", formula: v2, formulas, oils: [oil({ id: "batch-b1", internalName: "Éclat de Femme" }), oil({ formulaId: "f2", internalName: "Other" })] }), { title: "Éclat de Femme", source: "batch oil" });
});
test("an oil linked to an earlier version is found through the version chain", () => {
  assert.equal(resolveTitle({ batchId: "b1", formula: v2, formulas, oils: [oil({ name: "Arabian Tonka Type", formulaId: "f1", internalName: "Midnight Citrus" })] }).source, "Inspired Oil 'Arabian Tonka Type'");
});
test("nearest version beats an older one; then most recently updated; deleted oils never count", () => {
  const oils = [oil({ formulaId: "f1", internalName: "Old" }), oil({ formulaId: "f2", internalName: "Near A", updatedAt: new Date("2026-02-01") }), oil({ formulaId: "f2", internalName: "Near B", updatedAt: new Date("2026-03-01") }), oil({ formulaId: "f2", internalName: "Gone", deletedAt: new Date(), updatedAt: new Date("2026-09-01") })];
  assert.equal(resolveTitle({ batchId: "b1", formula: v2, formulas, oils }).title, "Near B");
});
test("falls back to the formula name; blank internal names are ignored; a cyclic parent chain ends", () => {
  assert.deepEqual(resolveTitle({ batchId: "b1", formula: v2, formulas, oils: [oil({ id: "batch-b1", internalName: "  " })] }), { title: "Tonka Type Formula", source: "formula name" });
  const loop = [{ id: "a", parentId: "b" }, { id: "b", parentId: "a" }];
  assert.equal(resolveTitle({ batchId: "x", formula: { id: "a", name: "A", parentId: "b" }, formulas: loop, oils: [] }).title, "A");
});
test("values for a 50 ml extrait", () => {
  const v = labelValues({ batch: { code: "2026-10", date: "2026-12-19", volumeMl: 50, concentration: 20 }, formula: { name: "Tonka", version: 2 }, title: "Éclat de Femme", maturationDays: 14, macerationDays: 28 });
  assert.equal(v.house, "Éclat de Femme", "{house} is the internal name, like {title}");
  assert.deepEqual([v.volume, v.floz, v.strength, v.version, v.ready, v.concentration], ["50 ml", "1.7 fl oz", "Extrait de parfum", "v2", "2027-01-30", "20%"]);
});
test("fillFields replaces known fields and reports unknown ones", () => {
  assert.deepEqual(fillFields("{volume} | {floz} {nope}", SAMPLE_VALUES), { text: "50 ml | 1.7 fl oz {nope}", unknown: ["nope"] });
  assert.deepEqual(fillFields("{x}{x}{y}", SAMPLE_VALUES).unknown, ["x", "y"]);
});
test("a weighed batch shared over three units prints a short volume", () => {
  const v = labelValues({ batch: { code: "W", date: "2026-12-19", volumeMl: 115 / 3, concentration: 100 }, formula: { name: "Tonka", version: 2 }, title: "T", maturationDays: 14, macerationDays: 28 });
  assert.equal(v.volume, "38.33 ml");
});
