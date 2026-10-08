import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { toDeletedRows } from "../src/lib/deletedItems";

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

test("nothing deleted gives an empty list, and a row without a date sorts last instead of breaking", () => {
  assert.deepEqual(toDeletedRows({ materials: [], formulas: [], accords: [], inspiredOils: [] }), []);
  const rows = toDeletedRows({ ...input, accords: [{ id: "a2", name: "Odd", deletedAt: null, components: [] }] });
  assert.equal(rows.at(-1)!.id, "a2");
});

test("the page is behind sign-in, lists only deleted records, and is in the sidebar", () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");
  const page = read("app", "deleted", "page.tsx");
  assert.ok(page.indexOf("await requireSession()") > -1 && page.indexOf("await requireSession()") < page.indexOf("listDeleted("), "session first, then the data");
  const queries = read("db", "queries.ts");
  const fn = queries.slice(queries.indexOf("export async function listDeleted"));
  assert.equal((fn.slice(0, fn.indexOf("\n}\n")).match(/isNotNull\(\w+\.deletedAt\)/g) ?? []).length, 4, "all four tables, deleted rows only");
  assert.ok(read("components", "Sidebar.tsx").includes('href: "/deleted"'));
  assert.ok(read("components", "DeletedClient.tsx").includes("restoreItems("), "Restore uses the existing, session-checked action");
  const client = read("components", "DeletedClient.tsx");
  assert.ok(/finally \{\s*setBusy\(null\)/.test(client), "a failed restore does not leave every button disabled");
  assert.ok(client.includes('role="alert"'), "and says that it failed");
});
