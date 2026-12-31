import assert from "node:assert/strict";
import test from "node:test";
import { ALL_FULL, INVITE_DEFAULT, MODULES, SHOWS, allows, mayName, moduleOf, parsePermissions, visibleUse } from "../src/lib/permissions";

test("anything missing or unreadable is no access", () => {
  for (const bad of [null, undefined, 7, true, "", "{", "[]", "null", '"full"', '{"formulas":"admin"}', '{"formulas":true}', '{"formulas":["full"]}', '{"__proto__":{"formulas":"full"}}']) {
    assert.equal(allows(parsePermissions(bad), "formulas", "view"), false, String(bad));
  }
  const p = parsePermissions('{"formulas":"view","materials":"edit","other":"edit"}');
  assert.deepEqual([allows(p, "formulas", "view"), allows(p, "formulas", "edit"), allows(p, "materials", "view"), allows(p, "shopping", "view")], [true, false, true, false]);
  assert.equal(Object.keys(p).length, 12, "unknown modules are dropped, missing ones are none");
});

test("each level includes the ones before it", () => {
  const levels = ["none", "view", "edit", "full"].map((l) => parsePermissions({ formulas: l }));
  assert.deepEqual(levels.map((x) => (["view", "edit", "full"] as const).filter((n) => allows(x, "formulas", n)).length), [0, 1, 2, 3]);
  assert.ok(MODULES.every((m) => allows(ALL_FULL, m.key, "full")));
});

test("the modules, and what an invitation starts with", () => {
  assert.deepEqual(MODULES.map((m) => m.key), ["materials", "shopping", "oils", "formulas", "accords", "evaluations", "production", "labels", "orders", "finance", "feeds", "settings"]);
  const closed = ["settings", "orders", "finance"];
  assert.ok(MODULES.every((m) => INVITE_DEFAULT[m.key] === (closed.includes(m.key) ? "none" : "view")), "customers and money are given on purpose");
  assert.equal(allows(parsePermissions('{"materials":"full","settings":"full"}'), "orders", "view"), false, "an account from before Orders does not get it by itself");
});

test("one module shows only what it needs of another", () => {
  assert.ok(SHOWS.production.includes("formulas") && !SHOWS.shopping.includes("formulas"));
  assert.equal(mayName(parsePermissions({ production: "view" }), "formulas"), true);
  assert.equal(mayName(parsePermissions({ shopping: "full" }), "formulas"), false);
  // A formula's entry in "used in" names accords, so nobody may see formulas without accords.
  for (const { key } of MODULES) {
    const p = parsePermissions({ [key]: "view" });
    if (key !== "formulas" && mayName(p, "formulas")) assert.ok(mayName(p, "accords"), key);
  }
  assert.ok(SHOWS.formulas.includes("accords"));
});

test("a record's type gives its module, and an unknown type gives none", () => {
  assert.deepEqual(["formula", "accords", "ingredient", "inspiredOils", "batches", "bottlings"].map(moduleOf), ["formulas", "accords", "materials", "oils", "production", "oils"]);
  for (const bad of ["", "settings", "constructor", "__proto__", "Formula", null, undefined, {}, ["formula"]]) assert.equal(moduleOf(bad), null);
});

test("where a material is used gives a number, not names, for what a person may not see", () => {
  const used = {
    formulas: [{ id: "f", name: "Secret", version: 1, direct: false, via: ["Base"] }],
    accords: [{ id: "a", name: "Base" }],
    batches: [{ id: "b", code: "B-1", date: "2026-01-02", grams: 3 }],
    lastUsed: "2026-01-02",
  };
  const none = visibleUse(parsePermissions({ materials: "full", shopping: "full" }), used);
  assert.deepEqual(none, { formulas: [], accords: [], batches: [], lastUsed: null, hidden: { formulas: 1, accords: 1, batches: 1 } });
  const accords = visibleUse(parsePermissions({ materials: "view", accords: "view" }), used);
  assert.deepEqual([accords.accords.length, accords.hidden], [1, { formulas: 1, accords: 0, batches: 1 }]);
  assert.deepEqual(visibleUse(ALL_FULL, used), { ...used, hidden: { formulas: 0, accords: 0, batches: 0 } });
});
