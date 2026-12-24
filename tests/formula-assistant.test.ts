import assert from "node:assert/strict";
import test from "node:test";
import { applyChanges, AskInput, checkChanges, describeSheet, effectOf, type RawAnswer, type SheetInput } from "../src/lib/formulaAssistant";
import type { Accord, Component, Ingredient } from "../src/db/schema";

const mat = (id: string, over: Partial<Ingredient> = {}): Ingredient => ({
  id, deletedAt: null, name: id, synonym: null, cas: null, type: "aroma-chemical", family: "woody", note: "heart",
  impact: 5, tenacity: 24, dilution: 10, solvent: null, dilutions: [], ifraLimit: null, supplier: null, suppliers: [],
  pricePerG: 1, stockG: 10, reorderG: 0, descriptors: [], tags: [], description: null, origin: null, maker: null,
  colour: null, solubility: null, usageNotes: null, safetyNotes: null, pyramidIcon: null, priceCurrency: null,
  priceOriginal: null, organLocation: null, lotNumber: null, expiryDate: null, lastUsedAt: null, owned: true,
  notes: null, archived: false, createdAt: new Date(0), updatedAt: new Date(0), ...over,
});

const acc: Accord = {
  id: "acc", deletedAt: null, name: "acc", family: "woody", classification: "Original", status: "concept", version: 1,
  parentId: null, description: null, sourceName: null, sourceUrl: null,
  components: [{ refId: "iso", kind: "ingredient", parts: 1 }], notes: null, createdAt: new Date(0), updatedAt: new Date(0),
};

const line = (refId: string, parts: number, dilution?: number, kind: Component["kind"] = "ingredient"): Component =>
  ({ refId, kind, parts, ...(dilution && { dilution }) });

const sheet = (over: Partial<SheetInput> = {}): SheetInput => ({
  name: "Test", brief: null, notes: null, concentration: 20, alcoholPricePerG: 0,
  components: [{ ...line("rose", 10, 100), comment: "keep" }, line("iso", 20, 10), line("rose", 5, 10), line("acc", 4, undefined, "accord")],
  ingredients: [
    mat("rose", { ifraLimit: 50 }), mat("iso"), mat("cedar", { dilutions: [50] }),
    mat("wish", { owned: false }), mat("gone", { deletedAt: new Date(0) }), mat("old", { archived: true }), mat("dry", { stockG: 0 }),
  ],
  accords: [acc],
  evaluations: [],
  ...over,
});

const raw = (action: "set" | "add" | "remove", ref: string, parts: number | null = null, dilution: number | null = null): RawAnswer["changes"][number] =>
  ({ action, ref, parts, dilution, reason: "why" });

const check = (changes: RawAnswer["changes"], input = sheet()) => checkChanges(changes, input, describeSheet(input).palette);

test("the brief numbers every line and lists only usable materials", () => {
  const { text, palette } = describeSheet(sheet());
  for (const ref of ["L1 rose", "L2 iso", "L3 rose", "L4 accord acc", "M1 cedar"]) assert.ok(text.includes(ref), ref);
  assert.deepEqual(palette.map((i) => i.id), ["cedar"]);
});

test("a missing IFRA limit is never called unrestricted", () => {
  const { text } = describeSheet(sheet());
  assert.match(text, /no limit recorded/);
  assert.doesNotMatch(text, /unrestricted/i);
});

test("supplier names are not sent", () => {
  const input = sheet();
  input.ingredients[0].supplier = "SecretShop";
  input.ingredients[0].suppliers = [{ name: "SecretShop", pricePerG: 1 }];
  assert.ok(!describeSheet(input).text.includes("SecretShop"));
});

test("an empty sheet and a missing material still make a brief", () => {
  assert.doesNotThrow(() => describeSheet(sheet({ components: [] })));
  const input = sheet({ components: [line("nope", 3)] });
  assert.match(describeSheet(input).text, /L1 missing material/);
  assert.deepEqual(applyChanges(input.components, check([raw("remove", "L1")], input).changes), []);
});

test("a change lands on the line named, though the material is dosed twice", () => {
  const { changes } = check([raw("set", "L3", 8)]);
  assert.equal(changes.length, 1);
  assert.ok(changes[0].kind === "set" && changes[0].index === 2);
  const out = applyChanges(sheet().components, changes);
  assert.equal(out[0].parts, 10);
  assert.equal(out[2].parts, 8);
});

test("a set keeps what it does not mention", () => {
  const [c] = check([raw("set", "L2", 30)]).changes;
  assert.ok(c.kind === "set");
  assert.deepEqual(c.to, { parts: 30, dilution: 10 });
});

test("suggestions that cannot be trusted are left out and counted", () => {
  const bad = [
    raw("remove", "L9"), raw("add", "M9", 1), raw("set", "L2", 0), raw("add", "M1"),
    raw("set", "L2", 5, 33), raw("set", "L4", 5, 10), raw("set", "L2", 20, 10),
  ];
  for (const b of bad) assert.deepEqual(check([b]), { changes: [], leftOut: 1 }, JSON.stringify(b));
  const all = check([raw("set", "L1", 12), raw("remove", "L1"), ...bad]);
  assert.equal(all.changes.length, 1);
  assert.equal(all.leftOut, bad.length + 1);
});

test("an added material takes its working strength", () => {
  const [c] = check([raw("add", "M1", 2)]).changes;
  assert.ok(c.kind === "add");
  assert.deepEqual(c.to, { parts: 2, dilution: 10 });
});

test("changes apply together without shifting lines", () => {
  const input = sheet();
  input.components.push({ ...line("iso", 1), comment: "stays" });
  const before = structuredClone(input.components);
  const out = applyChanges(input.components, check([raw("remove", "L1"), raw("set", "L3", 8), raw("add", "M1", 2)], input).changes);
  assert.deepEqual(out.map((c) => c.refId), ["iso", "rose", "acc", "iso", "cedar"]);
  assert.equal(out[1].parts, 8);
  assert.equal(out[3].comment, "stays");
  assert.deepEqual(input.components, before);
});

test("a request is checked before it is used", () => {
  const ok = {
    formulaId: "f1",
    components: [{ ...line("rose", 10, 100), comment: "keep" }],
    concentration: 20,
    turns: [{ role: "user", text: " why? " }],
  };
  const parsed = AskInput.parse(ok);
  assert.equal(parsed.components[0].comment, "keep");
  assert.equal(parsed.turns[0].text, "why?");

  const turn = { role: "user", text: "q" };
  const refused = (over: object) => assert.equal(AskInput.safeParse({ ...ok, ...over }).success, false, JSON.stringify(over));
  refused({ turns: [] });
  refused({ turns: Array(8).fill(turn) });
  refused({ turns: [turn, { role: "assistant", text: "a" }] });
  refused({ turns: [{ role: "user", text: "x".repeat(1001) }] });
  refused({ turns: [{ role: "user", text: "   " }] });
  refused({ components: [line("rose", NaN)] });
});

test("the effect names what goes over its IFRA limit, and counts missing prices", () => {
  const input = sheet({ ingredients: [mat("rose", { ifraLimit: 1 }), mat("iso", { pricePerG: 0 })] });
  const opts = { concentration: 20, alcoholPricePerG: 0 };
  const effect = (components: Component[]) => effectOf(components, input.ingredients, input.accords, opts);
  assert.deepEqual(effect([line("rose", 1, 10), line("iso", 99)]).overLimit, []);
  const over = effect([line("rose", 50, 100), line("iso", 50)]);
  assert.deepEqual(over.overLimit, ["rose"]);
  assert.equal(over.unpriced, 1);
  const empty = effect([]);
  assert.equal(empty.fadeHour, 0);
  assert.equal(empty.costPerG, 0);
});

test("a strength that cannot be dosed is never offered", () => {
  const input = sheet({ components: [], ingredients: [mat("a", { dilution: 10, dilutions: [0, -5, 150, Number.NaN, 1] })] });
  assert.match(describeSheet(input).text, /strengths 100, 10, 1%/);
  assert.deepEqual(check([raw("add", "M1", 1, 150)], input), { changes: [], leftOut: 1 });
});
