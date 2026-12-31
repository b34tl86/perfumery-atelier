import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { bottleRows, clickRow, materialUse, toDeletedRows } from "../src/lib/deletedItems";

const at = (iso: string) => new Date(iso);
const input = {
  materials: [
    { id: "m1", name: "Aldehyde C11", deletedAt: at("2026-10-01T10:00:00Z"), owned: true, stockG: 10 },
    { id: "m2", name: "Ambroxan", deletedAt: at("2026-10-05T10:00:00Z"), owned: false, stockG: 0 },
  ],
  formulas: [{ id: "f1", name: "Chypre Trial", deletedAt: at("2026-10-07T09:00:00Z"), version: 2, components: [{}, {}, {}] }],
  accords: [{ id: "a1", name: "Amber Base", deletedAt: at("2026-10-03T09:00:00Z"), components: [{}] }],
  inspiredOils: [{ id: "o1", name: "Oud Wood type", deletedAt: at("2026-10-06T09:00:00Z"), supplier: "In-House" }],
};

test("deleted items of every kind come back as one list, newest deletion first", () => {
  const rows = toDeletedRows(input);
  assert.deepEqual(rows.map((r) => `${r.kind}:${r.id}`), ["formulas:f1", "inspiredOils:o1", "ingredients:m2", "accords:a1", "ingredients:m1"]);
  // The kind is exactly what the restore action takes.
  assert.deepEqual([...new Set(rows.map((r) => r.kind))].sort(), ["accords", "formulas", "ingredients", "inspiredOils"]);
});

test("each row says enough to recognise the item", () => {
  const by = Object.fromEntries(toDeletedRows(input).map((r) => [r.id, r]));
  assert.equal(by.f1.label, "Formula");
  assert.equal(by.f1.detail, "v2, 3 lines");
  assert.equal(by.a1.detail, "1 line");
  assert.equal(by.m1.detail, "Owned, 10.000 g in stock");
  assert.equal(by.m2.detail, "Wishlist");
  assert.equal(by.o1.detail, "In-House");
  assert.equal(by.m1.name, "Aldehyde C11");
});

test("deleted bottles are named after their perfume, with their code and size", () => {
  const gone = at("2026-12-31T10:00:00Z");
  const bottles = bottleRows(
    [
      { id: "r1", kind: "oil_run", deletedAt: gone, record: { inspired_oil_id: "o1", code: "OIL-1", units: 2, volume_ml: 50 } },
      { id: "b1", kind: "batch", deletedAt: gone, record: { formula_id: "f1", code: "PRO-1", units: 1, volume_ml: 100 } },
      { id: "b2", kind: "batch", deletedAt: gone, record: { formula_id: "x", code: "PRO-2", units: 1, volume_ml: 50, made: { name: "Old Fougère" } } },
    ],
    { formulas: [{ id: "f1", name: "Chypre Trial" }], oils: [{ id: "o1", name: "Oud Wood type" }] },
  );
  const rows = toDeletedRows({ materials: [], formulas: [], accords: [], inspiredOils: [], bottles });
  assert.deepEqual(rows.map((r) => [r.kind, r.name, r.detail]), [
    ["bottlings", "Oud Wood type", "OIL-1, 2 × 50 ml"],
    ["batches", "Chypre Trial", "PRO-1, 1 × 100 ml"],
    ["batches", "Old Fougère", "PRO-2, 1 × 50 ml"],
  ]);
});

test("nothing deleted gives an empty list, and a row without a date sorts last instead of breaking", () => {
  assert.deepEqual(toDeletedRows({ materials: [], formulas: [], accords: [], inspiredOils: [] }), []);
  const rows = toDeletedRows({ ...input, accords: [{ id: "a2", name: "Odd", deletedAt: null, components: [] }] });
  assert.equal(rows.at(-1)!.id, "a2");
});

test("the page is behind sign-in, lists only deleted records, and is in the sidebar", () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");
  const page = read("app", "deleted", "page.tsx");
  assert.ok(page.indexOf("await requireAny(") > -1 && page.indexOf("await requireAny(") < page.indexOf("listDeleted("), "permission first, then the data");
  const queries = read("db", "queries.ts");
  const fn = queries.slice(queries.indexOf("export async function listDeleted"));
  assert.equal((fn.slice(0, fn.indexOf("\n}\n")).match(/isNotNull\(\w+\.deletedAt\)/g) ?? []).length, 4, "all four tables, deleted rows only");
  assert.ok(read("components", "Sidebar.tsx").includes('href: "/deleted"'));
  assert.ok(read("components", "DeletedClient.tsx").includes("restoreItems("), "Restore uses the existing, session-checked action");
  const client = read("components", "DeletedClient.tsx");
  assert.ok(/finally \{\s*setBusy\(null\)/.test(client), "a failed restore does not leave every button disabled");
  assert.ok(client.includes('role="alert"'), "and says that it failed");
});

test("a material is needed by anything live or made, and only missed by what is deleted", () => {
  const gone = at("2026-10-01T10:00:00Z");
  const ref = (...ids: string[]) => ids.map((refId) => ({ refId }));
  const use = materialUse({
    formulas: [
      { id: "f1", name: "Live", deletedAt: null, components: ref("m1", "a1") },
      { id: "f2", name: "Old", deletedAt: gone, components: ref("m2", "m1") },
    ],
    accords: [
      { id: "a1", name: "Deleted accord in Live", deletedAt: gone, components: ref("m3", "a2") },
      { id: "a2", name: "Inside it", deletedAt: gone, components: ref("m4") },
      { id: "a3", name: "Unused accord", deletedAt: gone, components: ref("m5") },
    ],
    oils: [{ id: "o1", internalName: null, date: gone, name: "Oil", deletedAt: null, additives: [{ ingredientId: "m6" }] }],
    made: [{ code: "B-1", deductions: [{ ingredientId: "m7" }] }],
  });
  const needed = (id: string) => [...(use.get(id)?.neededBy ?? [])];
  assert.deepEqual(["m1", "m3", "m4", "m6", "m7"].map(needed), [["Live"], ["Deleted accord in Live"], ["Inside it"], ["Oil"], ["batch B-1"]]);
  assert.deepEqual([needed("m2"), needed("m5"), needed("m8")], [[], [], []]);
  assert.deepEqual([...use.get("m2")!.missedBy], ["Old"]);
  const [row] = toDeletedRows({ ...input, materials: [input.materials[0]], formulas: [], accords: [], inspiredOils: [] }, use);
  assert.deepEqual([row.neededBy, row.missedBy], [["Live"], ["Old"]]);
});

test("a click turns one row on or off, and Shift adds the rows in between, either way up", () => {
  const keys = ["a", "b", "c", "d", "e"];
  const pick = (picked: string[], key: string, last: string | null, shift: boolean) => [...clickRow(keys, new Set(picked), key, last, shift)].sort().join("");
  assert.equal(pick(["a"], "c", "a", false), "ac");
  assert.equal(pick(["a", "c"], "c", "c", false), "a");
  assert.equal(pick(["b"], "d", "b", true), "bcd");
  assert.equal(pick(["a", "d"], "b", "d", true), "abcd", "upwards, keeping what was already selected");
  assert.equal(pick([], "c", null, true), "c", "nothing to start from");
  assert.equal(pick([], "c", "gone", true), "c", "the start is hidden by a search");
});
