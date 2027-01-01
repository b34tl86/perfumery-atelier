import assert from "node:assert/strict";
import test from "node:test";
import type { Ingredient } from "../src/db/schema";
import { dirtyFields, parseNum, toDraft, toFormData, validate } from "../src/lib/materialDraft";
import { readMaterials } from "../src/lib/importMaterials";
import { EU_ALLERGENS, allergenForCas, readSpec, userTags, writeTags } from "../src/lib/materialSpec";

const issuesFor = (patch: Partial<ReturnType<typeof toDraft>>) =>
  validate({ ...toDraft(null), name: "Test", solvent: "DPG", ...patch }, new Date("2026-10-03"));
const has = (issues: ReturnType<typeof validate>, field: string, level: "error" | "warn") =>
  issues.some((i) => i.field === field && i.level === level);

test("spec properties round-trip through the tags array beside the user's own tags", () => {
  const tags = writeTags(["signature", "natural"], {
    fema: "2635",
    subFamily: "white floral",
    ifraStatus: "restricted",
    skinLimit: 2.5,
    allergens: ["linalool", "limonene"],
    sdsUrl: "https://example.com/sds?id=1,2&x=a b",
    form: "liquid",
    sg: 0.862,
    ri: 1.462,
    flashC: 76,
  });
  assert.deepEqual(userTags(tags), ["signature", "natural"]);
  // The save action splits tags on commas, so no stored entry may contain one.
  assert.ok(tags.every((t) => !t.includes(",")));
  const spec = readSpec(tags);
  assert.equal(spec.fema, "2635");
  assert.equal(spec.subFamily, "white floral");
  assert.equal(spec.sdsUrl, "https://example.com/sds?id=1,2&x=a b");
  assert.deepEqual(spec.allergens, ["linalool", "limonene"]);
  assert.equal(spec.sg, 0.862);
  assert.equal(spec.flashC, 76);
});

test("unrecorded properties leave no trace in tags, and junk entries are ignored", () => {
  assert.deepEqual(writeTags(["a"], readSpec([])), ["a"]);
  const spec = readSpec(["spec:sg=abc", "spec:form=gas", "spec:allergens=linalool|nonsense", "spec:broken"]);
  assert.equal(spec.sg, null);
  assert.equal(spec.form, null);
  assert.deepEqual(spec.allergens, ["linalool"]);
});

test("the EU list has 26 allergens and recognises a material by its CAS", () => {
  assert.equal(EU_ALLERGENS.length, 26);
  assert.equal(new Set(EU_ALLERGENS.map((a) => a.key)).size, 26);
  assert.equal(allergenForCas("78-70-6")?.key, "linalool");
  assert.equal(allergenForCas("24851-98-7"), null);
});

test("numbers parse strictly: blank is unrecorded, text is not a number", () => {
  assert.equal(parseNum(""), null);
  assert.equal(parseNum(" 0,862 "), 0.862);
  assert.equal(parseNum(".5"), 0.5);
  assert.ok(Number.isNaN(parseNum("1.2.3")));
  assert.ok(Number.isNaN(parseNum("12g")));
});

test("a material is neat until somebody says otherwise: new, from a table, or from a list", () => {
  assert.equal(toDraft(null).dilution, "100");
  assert.deepEqual(readMaterials("name,dilution\nIso E Super,\nCivet,10", []).rows.map((r) => r.dilution), [100, 10]);
  assert.deepEqual(readMaterials("Iso E Super\nHedione", []).rows.map((r) => r.dilution), [100, 100]);
});

test("a new material is valid once it has a name", () => {
  assert.ok(has(validate(toDraft(null)), "name", "error"));
  assert.deepEqual(issuesFor({}), []);
});

test("physical figures are bounded, with a softer warning for unusual values", () => {
  assert.ok(has(issuesFor({ sg: "8.62" }), "sg", "error"));
  assert.ok(has(issuesFor({ sg: "1.6" }), "sg", "warn"));
  assert.deepEqual(issuesFor({ sg: "0.862", ri: "1.462", flashC: "76" }), []);
  assert.ok(has(issuesFor({ ri: "14.62" }), "ri", "error"));
  assert.ok(has(issuesFor({ flashC: "48" }), "flashC", "warn"));
  assert.ok(has(issuesFor({ flashC: "abc" }), "flashC", "error"));
});

test("percentages stay within 0–100 and a dilution must name its solvent", () => {
  assert.ok(has(issuesFor({ ifraStatus: "restricted", ifraLimit: "120" }), "ifraLimit", "error"));
  assert.ok(has(issuesFor({ ifraStatus: "restricted", ifraLimit: "" }), "ifraLimit", "warn"));
  assert.ok(has(issuesFor({ ifraStatus: "restricted", ifraLimit: "2", skinLimit: "5" }), "skinLimit", "warn"));
  assert.ok(has(issuesFor({ dilution: "0" }), "dilution", "error"));
  assert.ok(has(issuesFor({ dilution: "10", solvent: "" }), "solvent", "warn"));
  assert.deepEqual(issuesFor({ dilution: "10", solvent: "DPG" }), []);
  assert.deepEqual(issuesFor({ dilution: "100", solvent: "" }), []);
});

test("identity checks catch a mistyped CAS without blocking the save", () => {
  assert.ok(has(issuesFor({ cas: "78-70-7" }), "cas", "warn"));
  assert.ok(has(issuesFor({ cas: "linalool" }), "cas", "warn"));
  assert.deepEqual(issuesFor({ cas: "78-70-6", fema: "2635" }), []);
  assert.ok(has(issuesFor({ sdsUrl: "sds.pdf" }), "sdsUrl", "error"));
});

test("dirty tracking lists exactly the fields that differ and clears when reverted", () => {
  const initial = toDraft(null);
  const edited = { ...initial, name: "Hedione", descriptors: ["jasmine"] };
  assert.deepEqual(dirtyFields(initial, edited).sort(), ["descriptors", "name"]);
  assert.deepEqual(dirtyFields(initial, { ...edited, name: "", descriptors: [] }), []);
});

test("the payload matches what the save action reads, with spec folded into tags", () => {
  const stored = {
    id: "m1",
    name: "Linalool",
    cas: "78-70-6",
    type: "aroma-chemical",
    family: "floral",
    note: "heart",
    impact: 6,
    tenacity: 12,
    dilution: 10,
    dilutions: [10, 1],
    solvent: "DPG",
    ifraLimit: 4.3,
    suppliers: [],
    pricePerG: 0.4,
    stockG: 50,
    reorderG: 10,
    descriptors: ["floral", "fresh"],
    tags: ["workhorse", "spec:fema=2635", "spec:sg=0.862"],
    owned: true,
  } as unknown as Ingredient;

  const draft = toDraft(stored);
  assert.deepEqual(draft.tags, ["workhorse"]);
  assert.equal(draft.fema, "2635");
  assert.equal(draft.ifraStatus, "restricted");
  assert.deepEqual(dirtyFields(draft, toDraft(stored)), []);

  const fd = toFormData({ ...draft, allergens: ["linalool"], descriptors: ["floral, fresh", "woody"] }, "m1");
  assert.equal(fd.get("id"), "m1");
  assert.equal(fd.get("ifraLimit"), "4.3");
  assert.equal(fd.get("dilutions"), "10, 1");
  assert.equal(fd.get("owned"), "1");
  assert.equal(fd.get("descriptors"), "floral  fresh, woody");
  const tags = String(fd.get("tags")).split(",").map((t) => t.trim());
  assert.deepEqual(userTags(tags), ["workhorse"]);
  assert.deepEqual(readSpec(tags).allergens, ["linalool"]);
  assert.equal(readSpec(tags).sg, 0.862);

  // Unrestricted clears the stored limit, which the formula maths reads as none.
  assert.equal(toFormData({ ...draft, ifraStatus: "unrestricted" }, "m1").get("ifraLimit"), "");
});
