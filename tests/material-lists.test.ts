import assert from "node:assert/strict";
import { test } from "node:test";
import { getTableColumns } from "drizzle-orm";
import { settings } from "../src/db/schema";
import { buildBackup } from "../src/lib/backup";
import { readMaterials } from "../src/lib/importMaterials";
import { readSuggestion } from "../src/lib/materialLookup";
import { cleanName, familyNames, keptAfter, listRows, nameProblem, namesIn, parseLists, setListNames, spell, spellMaterial, type ListedMaterial } from "../src/lib/materialLists";

const mat = (o: Partial<ListedMaterial> = {}): ListedMaterial => ({ maker: null, origin: null, type: "aroma-chemical", family: "woody", tags: [], ...o });
const none = parseLists("{}");

test("a damaged saved list never breaks a page", () => {
  for (const bad of [null, undefined, "", "{", "null", "[]", '{"maker":5}', '{"maker":[null,""," "]}']) assert.deepEqual(parseLists(bad).maker, [], String(bad));
  assert.deepEqual(parseLists('{"sub":["nofamily","a|b"]}').sub, ["a|b"]);
  assert.ok(parseLists("{}").sub.includes("citrus|bergamot"));
});

test("a name in use shows by itself as new, until it is kept", () => {
  const mats = [mat({ maker: "IFF" }), mat({ maker: " IFF " }), mat({ maker: "Kao" })];
  assert.deepEqual(listRows("maker", mats, [], { ...none, maker: ["Kao", "Symrise"] }).map((r) => [r.id, r.materials, r.isNew]), [["IFF", 2, true], ["Kao", 1, false], ["Symrise", 0, false]]);
});

test("built-in families are always there, and accords count as use", () => {
  const rows = listRows("family", [mat()], [{ family: "tea" }], none);
  assert.deepEqual(rows[0], { id: "tea", materials: 0, accords: 1, isNew: true, builtIn: false });
  assert.equal(rows.find((r) => r.id === "woody")?.builtIn, true);
});

test("a sub-family belongs to its family", () => {
  const rows = listRows("sub", [mat({ tags: ["spec:subFamily=Smoky%20tea"] })], [], { ...none, sub: [] });
  assert.deepEqual(rows.map((r) => r.id), ["woody|smoky tea"]);
});

test("a different capital or space takes the usual spelling; an exact match stays", () => {
  const mats = [mat({ maker: "GIVAUDAN" }), mat({ maker: "Givaudan" }), mat({ maker: "Givaudan" })];
  const names = namesIn(mats, [], none);
  assert.equal(spell("givaudan", names.maker), "Givaudan");
  assert.equal(spell("GIVAUDAN", names.maker), "GIVAUDAN");
  assert.deepEqual(spellMaterial({ maker: "givau dan", type: "Essential Oil", other: 1 }, names), { maker: "Givaudan", type: "essential-oil", other: 1 });
  assert.deepEqual(spellMaterial({ maker: null }, names), { maker: null });
});

test("a name is refused when blank, too long or there already", () => {
  const rows = [{ id: "Givaudan" }];
  assert.match(nameProblem("maker", " ", rows)!, /Enter/);
  assert.match(nameProblem("maker", "x".repeat(81), rows)!, /80/);
  assert.match(nameProblem("maker", "GIVAUDAN", rows)!, /already/);
  assert.equal(nameProblem("maker", "Robertet", rows), null);
  assert.equal(cleanName("sub", " Smoky | Tea "), "smoky tea");
});

test("renaming a family carries its sub-families along", () => {
  const next = keptAfter("family", { ...none, family: ["tea"], sub: ["tea|smoky", "rose|x"] }, "tea", "black-tea");
  assert.deepEqual([next.family, next.sub], [["black-tea"], ["black-tea|smoky", "rose|x"]]);
});

test("an import keeps an unknown family or type as a new one; a blank one gets the default", () => {
  const { rows } = readMaterials("Material,Type,Family\nA,Isolate,Tea\nB,,\nC,Essential oil,woody amber\nD,aroma,Musk", []);
  assert.deepEqual(rows.map((r) => [r.type, r.family]), [["isolate", "tea"], ["aroma-chemical", "woody"], ["essential-oil", "woody"], ["aroma-chemical", "musk"]]);
});

test("a lookup keeps a new family, but not a sentence or a non-answer", () => {
  const family = (f: unknown) => readSuggestion(JSON.stringify({ family: f })).family;
  assert.equal(family("Tea"), "tea");
  assert.equal(family("Woody"), "woody");
  for (const bad of [null, 5, "unknown", "somewhere between floral and green, with moss"]) assert.equal(family(bad), null);
});

test("menus offer the added names after the app's own", () => {
  setListNames(namesIn([mat({ family: "tea" })], [], none));
  assert.equal(familyNames()[0], "citrus");
  assert.equal(familyNames().at(-1), "tea");
  setListNames(namesIn([], [], none));
});

test("a backup carries the kept names", () => {
  const { tables } = buildBackup({ settings: [{ id: "settings", materialLists: '{"maker":["IFF"]}' }] }, { now: new Date(0), includeFiles: false });
  assert.equal(tables.settings[0].materialLists, '{"maker":["IFF"]}');
  assert.ok("materialLists" in getTableColumns(settings), "read with the rest of the settings row");
});
