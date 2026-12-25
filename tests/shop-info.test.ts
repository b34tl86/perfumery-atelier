import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeSuggestions, readShopInfo } from "../src/lib/shopInfo";

const mine = (over = {}) => ({ name: "Mossy Test", synonym: "", cas: "", ...over });
const fraterworks = `<nav>CAS: 64-17-5</nav><main><p>CAS: 78-70-6</p><p>Synonyms: Vetybois</p><p>Classification: Heart Note</p>
Strength 7 &middot; Impact 5<h3>IFRA 51</h3><p>4.5% in finished product (Cat. 4)</p><h3>Odour Family</h3><p>Woody</p><h3>Appearance</h3><p>Colourless liquid</p>
<h3>Longevity</h3><p>Lasts &gt; 24 hours on a smelling strip.</p><h3>Odour Profile</h3><p>A rich mossy woody profile without the heavy earthy side.</p><h3>Uses</h3><p>A fixative in chypres.</p></main>`;

test("Fraterworks: labelled facts are read, and nothing from the menu", () => {
  const s = readShopInfo("Fraterworks", fraterworks, { title: "Mossy Test", vendor: "Fraterworks", type: "Aromachem" }, mine());
  assert.deepEqual([s.cas, s.synonym, s.note, s.family, s.type, s.form, s.tenacity, s.ifraLimit, s.impact, s.maker], ["78-70-6", "Vetybois", "heart", "woody", "aroma-chemical", "liquid", 24, 4.5, 7, null]);
  assert.equal(s.description, "A rich mossy woody profile without the heavy earthy side.");
  assert.equal(s.usageNotes, "A fixative in chypres.");
  assert.deepEqual(s.descriptors, ["mossy", "woody"]);
  assert.deepEqual(s.allergens, ["linalool"]);
  assert.equal(s.confidence, "high");
});

test("no restriction leaves the IFRA limit blank", () => {
  const s = readShopInfo("Fraterworks", fraterworks.replace("4.5% in finished product (Cat. 4)", "No restriction for category 4"), { title: "Mossy Test" }, mine());
  assert.equal(s.ifraLimit, null);
});

test("Bulkaroma: maker, tags as odour words, and no chemical formula as a synonym", () => {
  const s = readShopInfo("Bulkaroma", "<main><p>CAS#: 111-27-3</p><p>Appearance: colorless clear liquid</p><p>Other Names: 5-butyl-4-methyloxolan-2-one, hexyl alcohol</p><p>Cat 4</p><p>30%</p></main>",
    { title: "Alcohol C6 - PFW", vendor: "PFW", type: "Aromatic Chemicals", tags: ["Fruity", "Green"] }, mine({ name: "Alcohol C-06", synonym: "Alcohol C6 hexanol" }));
  assert.deepEqual([s.cas, s.synonym, s.maker, s.type, s.ifraLimit, s.description], ["111-27-3", "hexyl alcohol", "PFW", "aroma-chemical", 30, null]);
  assert.deepEqual(s.descriptors, ["fruity", "green"]);
  assert.equal(readShopInfo("Bulkaroma", "", { title: "x", vendor: "Indian Manufacturer" }, mine()).maker, null);
});

test("another CAS, or a page with another name, is never trusted enough to fill boxes", () => {
  assert.equal(readShopInfo("Fraterworks", fraterworks, { title: "Mossy Test" }, mine({ cas: "80-56-8" })).confidence, "low");
  const other = readShopInfo("Fraterworks", fraterworks, { title: "Rose Oxide" }, mine());
  assert.equal(other.confidence, "low");
  assert.match(other.notesForUser!, /Rose Oxide/);
});

test("a second source only fills what the first left blank", () => {
  const a = readShopInfo("Fraterworks", fraterworks, { title: "Mossy Test" }, mine());
  const m = mergeSuggestions(a, { ...a, description: "Other words.", solubility: "ethanol", descriptors: ["dry"] });
  assert.equal(m.description, a.description);
  assert.equal(m.solubility, "ethanol");
  assert.deepEqual(m.descriptors, ["mossy", "woody", "dry"]);
});
