import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { batchOilRecord, oilLabelValues, oilMatchesSearch, recreationOf, suggestRecreation } from "../src/lib/inspiredOils";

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

// Names as they are in the atelier's own data.
const FORMULAS = [
  "Armani Prive - Bois d'Encen Type Formula", "Boss - Bottled Elixir Type Formula", "Byredo - Blanche Type Formula", "Byredo - Gypsy Water",
  "Bois Imperial - Ganymede 2", "Maison Francis Kurkdjian - Aqua Media", "Montale - Arabian Tonka", "Montale - Arabian Tonka Type Formula",
  "Nasomatto - Nudiflorum Type Formula (Leo de Parfum)", "Dior - Bois d’Argent Type Formula", "🌞Amouge - Purpose",
].map((name, i) => ({ id: `f${i}`, name, deletedAt: null as Date | null }));
const suggest = (name: string) => suggestRecreation({ name, formulaId: null }, FORMULAS)?.name ?? null;

test("an unlinked oil is offered the formula named after the same perfume", () => {
  assert.equal(suggest("Hugo Boss - Bottled Elixir"), "Boss - Bottled Elixir Type Formula", "brand spelled differently");
  assert.equal(suggest("Montale - Arabian Tonka"), "Montale - Arabian Tonka", "an exact name wins over a longer one");
  assert.equal(suggest("Nasomatto | Nudiflorum"), "Nasomatto - Nudiflorum Type Formula (Leo de Parfum)", "| as the separator, a source in brackets");
  assert.equal(suggest("Amouge - Purpose"), "🌞Amouge - Purpose", "emoji ignored");
});

test("a shared brand alone is never a match", () => {
  assert.equal(suggest("Byredo | Bal D'Afrique"), null);
  assert.equal(suggest("Maison Francis | Grand Soir"), null);
  assert.equal(suggest("Giorgio Armani - Si"), null);
  assert.equal(suggest("Essential Parfum | Bois Imperial"), null, "words of another formula's brand don't count either");
});

test("a linked oil, or a deleted formula, gets no suggestion", () => {
  assert.equal(suggestRecreation({ name: "Montale - Arabian Tonka", formulaId: "f6" }, FORMULAS), null);
  const gone = FORMULAS.map((f) => (f.name.startsWith("Boss") ? { ...f, deletedAt: new Date() } : f));
  assert.equal(suggestRecreation({ name: "Hugo Boss - Bottled Elixir", formulaId: null }, gone), null);
});

test("an oil's label is titled with its internal name", () => {
  const v = oilLabelValues({
    oil: { internalName: "  Obsidian Crown ", name: "Hugo Boss - Bottled Elixir", targetVolume: 50, concentratePercent: 30 },
    formula: { name: "Boss - Bottled Elixir Type Formula", version: 2 },
    made: "2026-12-20",
    batch: null,
    maturationDays: 14,
    macerationDays: 28,
  });
  assert.equal(v.title, "Obsidian Crown");
  assert.equal(v.house, "Obsidian Crown", "{house} is the internal name too");
  assert.equal(v.volume, "50 ml");
  assert.equal(v.floz, "1.7 fl oz");
  assert.equal(v.concentration, "30%");
  assert.equal(v.formula, "Boss - Bottled Elixir Type Formula");
  assert.equal(v.version, "v2");
  assert.equal(v.made, "2026-12-20", "the oil's saved date");
  assert.equal(v.ready, "2026-12-20", "a bought oil is ready when it is bought");
  assert.equal(v.code, "", "a bought oil has no batch code");
  const bare = oilLabelValues({ oil: { internalName: null, name: "X", targetVolume: 30, concentratePercent: 20 }, formula: null, made: "2026-12-20", batch: null, maturationDays: 14, macerationDays: 28 });
  assert.equal(bare.title, "", "no internal name: the title is typed at print, not guessed");
  assert.equal(bare.formula, "");
});

test("an oil made by a batch is labelled with that batch's code, date and ready date", () => {
  const v = oilLabelValues({
    oil: { internalName: "Velvet Bloom", name: "Chypre - Batch 2026-10", targetVolume: 50, concentratePercent: 20 },
    formula: { name: "Chypre", version: 3 },
    made: "2026-12-22",
    batch: { code: "2026-10", date: "2026-12-19" },
    maturationDays: 14,
    macerationDays: 28,
  });
  assert.deepEqual([v.code, v.made, v.ready], ["2026-10", "2026-12-19", "2027-01-30"], "as Production would print it");
});

test("a batch can be given an internal name, when recorded or from its label dialog, and it is saved on the batch's own oil", () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");
  const production = read("components", "ProductionClient.tsx");
  assert.ok(production.includes('name="internalName"'), "the new batch form has the field");
  assert.ok(production.includes("saveBatchInternalName("), "the label dialog saves one for a recorded batch");
  const actions = read("app", "actions", "index.ts");
  const save = actions.slice(actions.indexOf("export async function saveBatch("), actions.indexOf("export async function deleteBatch("));
  assert.ok(/formData\.get\("internalName"\)/.test(save), "saveBatch reads it");
  assert.ok(/export async function saveBatchInternalName\(/.test(actions));
  assert.ok(/`batch-\$\{batchId\}`/.test(actions), "it names the batch's own oil, the one labels look at first");
});
