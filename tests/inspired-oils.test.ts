import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { batchOilRecord, oilMatchesSearch, recreationOf } from "../src/lib/inspiredOils";

test("an oil shows its recreation only when the formula is live", () => {
  const formulas = [{ id: "f1", name: "Aventus type", deletedAt: null }, { id: "f2", name: "Old", deletedAt: new Date() }];
  assert.deepEqual(recreationOf({ formulaId: "f1" }, formulas), { id: "f1", name: "Aventus type" });
  assert.equal(recreationOf({ formulaId: "f2" }, formulas), null);
  assert.equal(recreationOf({ formulaId: "missing" }, formulas), null);
  assert.equal(recreationOf({ formulaId: null }, formulas), null);
});

const oil = { name: "Baccarat Rouge type", supplier: "Luzi", internalName: "Red Crystal No. 3" };

test("search finds an inspired oil by its name, its supplier, or the internal name you gave it", () => {
  assert.equal(oilMatchesSearch(oil, ""), true, "no search lists everything");
  assert.equal(oilMatchesSearch(oil, "baccarat"), true);
  assert.equal(oilMatchesSearch(oil, "LUZI"), true);
  assert.equal(oilMatchesSearch(oil, "red crystal"), true, "the internal name is searched");
  assert.equal(oilMatchesSearch(oil, "  crystal no. 3 "), true, "spaces around the search are ignored");
  assert.equal(oilMatchesSearch(oil, "oud"), false);
  assert.equal(oilMatchesSearch({ name: "Oud Wood", supplier: null, internalName: null }, "wood"), true, "an oil without one still works");
  assert.equal(oilMatchesSearch({ name: "Oud Wood", supplier: null, internalName: null }, "null"), false);
});

const batch = { id: "b1", code: "B-20261009-412", date: "2026-10-09", volumeMl: 50, concentration: 20, units: 6 };
const formula = { name: "Chypre Trial", version: 3 };

test("a recorded batch becomes an inspired oil that carries the batch's details", () => {
  const { insert } = batchOilRecord({ batch, formula, compoundG: 52.2, materialCost: 41.5 });
  assert.equal(insert.id, "batch-b1");
  assert.equal(insert.name, "Chypre Trial - Batch B-20261009-412");
  assert.equal(insert.supplier, "In-House");
  assert.equal(insert.quantity, 52.2);
  assert.equal(insert.price, 41.5);
  assert.equal(insert.targetVolume, 50, "volume from the batch, not the default");
  assert.equal(insert.concentratePercent, 20, "concentration from the batch");
  assert.equal(insert.date.toISOString(), "2026-10-09T00:00:00.000Z", "the batch's date, not the moment it was saved");
  assert.equal(insert.description, "Formula Chypre Trial v3, batch B-20261009-412, 6 units of 50 ml at 20%, made 2026-10-09");
});

test("saving the batch again refreshes those details and never touches what you typed on the oil", () => {
  const { update } = batchOilRecord({ batch: { ...batch, units: 1 }, formula, compoundG: 8.7, materialCost: 7 });
  assert.deepEqual(Object.keys(update).sort(), ["concentratePercent", "date", "description", "name", "price", "quantity", "targetVolume"]);
  assert.ok(!("internalName" in update), "the internal name is yours; a re-save does not clear it");
  assert.ok(!("additives" in update) && !("targetMargin" in update), "nor the oil's own costing choices");
  assert.match(update.description, /1 unit of 50 ml/);
});

test("a batch with a date that will not parse still records, dated now", () => {
  const { insert } = batchOilRecord({ batch: { ...batch, date: "not a date" }, formula, compoundG: 1, materialCost: 0 });
  assert.ok(!Number.isNaN(insert.date.getTime()));
});

test("the internal name is on the form, in the list and in the search, and editing an oil keeps it", () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");
  const client = read("components", "InspiredOilsClient.tsx");
  assert.ok(client.includes('name="internalName"'), "the add form has the field");
  assert.ok(client.includes('fd.append("internalName"'), "the edit panel sends it");
  assert.ok(client.includes("oilMatchesSearch("), "the list's search uses the shared rule");
  assert.ok(/oil\.internalName &&/.test(client), "the list shows it when there is one");
  const actions = read("app", "actions", "index.ts");
  assert.ok(/formData\.has\("internalName"\)/.test(actions), "a save that does not mention it leaves it alone");
  assert.ok(read("db", "schema.ts").includes('internalName: text("internal_name")'));
});
