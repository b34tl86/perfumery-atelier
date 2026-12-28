import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { readOils } from "../src/lib/importOils";

const oil = (id: string, name: string, supplier: string | null, over = {}) => ({
  id, name, supplier, internalName: null, description: null, formulaId: null, quantity: 100, price: 60, ...over,
});
const library = [
  oil("a", "Acqua di Parma - Colonia", "Oud Al Meydan", { description: "Aureon Luce" }),
  oil("s1", "Baccarat", "Luzi"),
  oil("s2", "Baccarat", "Givaudan"),
];
const formulas = [{ id: "f1", name: "Colonia Type", deletedAt: null }];
const read = (text: string) => readOils(text, library, formulas);

test("a new oil needs its name, amount and price", () => {
  const r = read('Oil,Supplier,Batch ml,Total paid AED\nElysium,Luzi,100,"1,250.50"\nNo price,Luzi,100,\nNo amount,Luzi,,50\n,Luzi,1,1');
  assert.deepEqual(r.rows, [{ name: "Elysium", supplier: "Luzi", set: { name: "Elysium", supplier: "Luzi", quantity: 100, price: 1250.5 } }]);
  assert.deepEqual(r.skipped.map((s) => s.line), [3, 4, 5]);
});

test("the app's own export comes back as no change", () => {
  const r = read(
    "Oil,Internal name,Supplier,Recreated by,Description,Batch ml,Total paid AED,Cost/ml AED\r\nAcqua di Parma - Colonia,,Oud Al Meydan,,Aureon Luce,100.00,60.00,0.60",
  );
  assert.deepEqual([r.rows, r.unchanged, r.skipped, r.unknownColumns], [[], 1, [], []]);
});

test("a price list changes only what it carries, and a blank cell never wipes", () => {
  const r = read("Name;Description;Price\nacqua di parma - colonia;;AED 75");
  assert.deepEqual(r.rows, [{ id: "a", name: "Acqua di Parma - Colonia", supplier: "Oud Al Meydan", set: { price: 75 } }]);
});

test("two oils with one name are told apart by supplier, never guessed", () => {
  assert.equal(read("Oil,Supplier,Price\nBaccarat,Givaudan,80").rows[0].id, "s2");
  assert.match(read("Oil,Price\nBaccarat,80").skipped[0].reason, /supplier/i);
  assert.equal(read("Oil,Supplier,ml,Price\nBaccarat,Firmenich,50,80").rows[0].id, undefined, "another supplier's is a new oil");
});

test("the same oil twice in a file is taken once", () => {
  const r = read("Oil,Supplier,ml,Price\nX,Luzi,10,5\nx,luzi,20,6");
  assert.deepEqual([r.rows.length, r.skipped[0].line], [1, 3]);
});

test("an amount in another currency or unit is refused, not read as AED or ml", () => {
  const r = read("Oil,ml,Price\nA,100,$60\nB,100,USD 60\nC,1 kg,60\nD,100 ml,60 AED\nE,100,-5\nF,0,5");
  assert.deepEqual(r.rows.map((x) => x.name), ["D"]);
  assert.equal(r.skipped.length, 5);
  const usd = read("Oil,ml,Price USD\nA,100,60");
  assert.equal(usd.rows.length, 0);
  assert.match(usd.skipped[0].reason, /prices are in USD/);
});

test("a formula is linked by name, and an unknown one is said", () => {
  const r = read("Oil,Recreated by,ml,Price\nA,colonia type,1,1\nB,Nope,1,1");
  assert.equal(r.rows[0].set.formulaId, "f1");
  assert.ok(!("formulaId" in r.rows[1].set));
  assert.match(r.notes[0], /Nope/);
});

test("text the export made safe for spreadsheets loses its apostrophe again", () => {
  assert.equal(read("Oil,ml,Price\n'@home,1,1").rows[0].name, "@home");
});

test("text without a name column says so", () => {
  assert.match(read("just a name\nanother").skipped[0].reason, /Oil or Name/);
  assert.deepEqual(read("  ").rows, []);
});

const page = (f: string) => fs.readFileSync(path.join(__dirname, "..", "src", "components", f), "utf8");
test("Materials and Inspired oils switch between cards and list with the same control as Formulas and Accords", () => {
  for (const f of ["LibraryClient.tsx", "IngredientsClient.tsx", "InspiredOilsClient.tsx"]) {
    assert.match(page(f), /<ViewSwitch /, f);
    assert.match(page(f), /className="m-cards"/, f);
  }
});

test("two oils alike in name and supplier are told apart by internal name, or left alone with what to do", () => {
  const twins = [oil("t1", "Erba Pura", "Oud", { internalName: "First" }), oil("t2", "Erba Pura", "Oud", { internalName: "Second" })];
  assert.equal(readOils("Oil,Internal name,Supplier,Price\nErba Pura,second,Oud,70", twins, []).rows[0].id, "t2");
  assert.match(readOils("Oil,Supplier,Price\nErba Pura,Oud,70", twins, []).skipped[0].reason, /same supplier.*internal name/);
});

test("a search box keeps room to type in on a phone", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "src", "app", "globals.css"), "utf8");
  assert.match(css, /\.m-toolbar > \.m-field\.flex-1 \{ min-width: min\(100%, 190px\); \}/);
});

test("every library page has one Import / Export button, standing where Formulas has it", () => {
  const order = [/<ExportMenu/, /Dilute<|>Compare</, /variant="primary"/];
  for (const f of ["LibraryClient.tsx", "IngredientsClient.tsx", "InspiredOilsClient.tsx"]) {
    const header = page(f).split("<PageHeader")[1].split(/variant="primary"/)[0] + 'variant="primary"';
    const at = order.map((r) => header.search(r)).filter((i) => i >= 0);
    assert.ok(at.length >= 2, `${f} has them`);
    assert.deepEqual(at, [...at].sort((a, b) => a - b), f);
    assert.match(header, /onImport=/, f);
    assert.doesNotMatch(header, />Import</, `${f} has no second Import button`);
  }
  assert.match(page("ExportMenu.tsx"), /Import \/ Export/);
});
