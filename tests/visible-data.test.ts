import assert from "node:assert/strict";
import test from "node:test";
import { hideNames, materialUse } from "../src/lib/deletedItems";
import { ALL_FULL, parsePermissions } from "../src/lib/permissions";
import { pageSettings, photosOf, visibleCounts, visibleData } from "../src/lib/visibleData";

const data = { ingredients: [1], accords: [2], formulas: [3], settings: {} };
const only = (...m: string[]) => parsePermissions(Object.fromEntries(m.map((k) => [k, "view"])));

test("a list is kept only for somebody who may open its module, or a page that shows it", () => {
  assert.deepEqual(visibleData(data, only("shopping"), "shopping"), { ...data, accords: [], formulas: [] });
  assert.deepEqual(visibleData(data, only("production"), "production"), data);
  assert.deepEqual(visibleData(data, only("feeds")), { ...data, ingredients: [], accords: [], formulas: [] });
  assert.deepEqual(visibleData(data, ALL_FULL), data);
  assert.deepEqual(visibleData(data, only("feeds"), "production"), { ...data, ingredients: [], accords: [], formulas: [] }, "a page shows nothing to somebody who cannot open it");
});

test("without a page, what a module shows of others stays out: search leads to pages", () => {
  assert.deepEqual(visibleData(data, only("formulas")), { ...data, ingredients: [], accords: [] });
});

test("formulas on a page keep what they are made of, so no cost is wrong and no line looks broken", () => {
  assert.deepEqual(visibleData(data, only("shopping", "formulas"), "shopping"), data);
  assert.deepEqual(visibleData(data, only("oils", "formulas"), "oils"), data);
  assert.deepEqual(visibleData(data, only("shopping", "accords"), "shopping"), { ...data, formulas: [] });
});

test("the menu's counts are sent only for what can be opened", () => {
  const counts = { materials: 1, accords: 2, formulas: 3, inspiredOils: 4, toBuy: 5 };
  assert.deepEqual(visibleCounts(counts, ALL_FULL), counts);
  assert.deepEqual(visibleCounts(counts, only("shopping")), { materials: 0, accords: 0, formulas: 0, inspiredOils: 0, toBuy: 5 });
  assert.deepEqual(visibleCounts(counts, only("production")), { materials: 0, accords: 0, formulas: 0, inspiredOils: 0, toBuy: 0 });
});

test("a page gets the settings it works with, and none of the others", () => {
  const row = { alcoholPricePerG: 1, houseName: "House", googleApiKey: "secret", openaiApiKey: "secret", anthropicApiKey: "secret", aiModel: "m", profileEmail: "e", supplierShops: "[]" };
  const sent = pageSettings(row as never);
  assert.equal(sent.alcoholPricePerG, 1);
  assert.equal(sent.houseName, "House");
  assert.ok(!["googleApiKey", "openaiApiKey", "anthropicApiKey", "aiModel", "profileEmail", "supplierShops"].some((k) => k in sent));
});

test("photo versions are sent only for the records on the page", () => {
  assert.deepEqual(photosOf({ a: 1, b: 2 }, [{ id: "b" }, { id: "c" }]), { b: 2 });
});

test("Deleted says a material is still needed without naming what may not be seen", () => {
  const uses = {
    formulas: [{ id: "f", name: "Secret formula", deletedAt: null, components: [{ refId: "m" }, { refId: "a" }] }],
    accords: [{ id: "a", name: "Secret accord", deletedAt: null, components: [{ refId: "m" }] }],
    oils: [{ id: "o", internalName: null, date: new Date(0), name: "Secret oil", deletedAt: null, additives: [{ ingredientId: "m" }] }],
    made: [{ code: "SECRET-1", deductions: [{ ingredientId: "m" }] }],
  };
  const needed = (p: ReturnType<typeof only>) => [...materialUse(hideNames(uses, p)).get("m")!.neededBy];
  assert.deepEqual(needed(only("materials")), ["a formula", "an accord", "an inspired oil", "a batch"]);
  assert.deepEqual(needed(ALL_FULL), ["Secret formula", "Secret accord", "Secret oil", "batch SECRET-1"]);
  assert.deepEqual(needed(only("materials", "accords")), ["a formula", "Secret accord", "an inspired oil", "a batch"]);
});
