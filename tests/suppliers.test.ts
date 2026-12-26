import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { photoPages, readableShops } from "../src/lib/shopPhoto";
import { knownLayout, shopProduct } from "../src/lib/shopPrice";
import { searchLink } from "../src/lib/shopSearch";
import { BUILT_IN, parseSuppliers, setAddedSuppliers, siteOf, supplierProblem, supplierRows } from "../src/lib/suppliers";

afterEach(() => setAddedSuppliers([]));

test("a typed website becomes a clean address, and nothing private is accepted", () => {
  for (const [typed, site] of [["shop.com", "https://shop.com"], [" http://WWW.Shop.com/en?x=1 ", "https://www.shop.com"], ["shop.co.uk", "https://shop.co.uk"]]) assert.equal(siteOf(typed), site);
  for (const bad of ["", "shop", "localhost", "127.0.0.1", "https://10.0.0.1/", "https://[::1]/", "shop.com:8080", "https://a:b@shop.com", "ftp://shop.com", "javascript:alert(1)"]) assert.equal(siteOf(bad), null, bad);
});

test("a damaged saved list never breaks a page", () => {
  for (const bad of [null, undefined, "", "{", "{}", "[null,1,{}]", '[{"name":" "}]']) assert.deepEqual(parseSuppliers(bad), []);
  assert.deepEqual(parseSuppliers('[{"name":"A","site":"javascript:x","reads":true}]'), [{ name: "A", site: "", reads: false }]);
});

test("a supplier is refused when it has no name, a bad site, or is there already", () => {
  assert.equal(supplierProblem("New Shop", "https://new.com", BUILT_IN), null);
  assert.equal(supplierProblem("New Shop", "", BUILT_IN), null);
  assert.match(supplierProblem(" ", "", BUILT_IN)!, /name/);
  assert.match(supplierProblem("New", null, BUILT_IN)!, /not valid/);
  assert.match(supplierProblem("bulk aroma", "", BUILT_IN)!, /Bulkaroma is already/);
  assert.match(supplierProblem("Other", "https://www.fraterworks.com", BUILT_IN)!, /Fraterworks is already/);
});

test("materials are counted once per supplier, whatever the spelling", () => {
  const rows = supplierRows(
    [
      { suppliers: [{ name: "BulkAroma" }, { name: "x", url: "https://www.bulkaroma.com/products/a" }] },
      { suppliers: [{ name: "BurlkAroma" }, { name: "PerfumersApprentice" }] },
      { suppliers: [{ name: "Corner Shop" }, { name: "" }] },
      { suppliers: [{ name: "corner shop" }, { name: "Mine" }] },
      { suppliers: null },
      { supplier: "Perfumers World", suppliers: [] },
      { supplier: "Bulkaroma", suppliers: [{ name: "Mine" }] },
    ],
    [{ name: "Mine", site: "", reads: false }],
  );
  const count = Object.fromEntries(rows.map((r) => [r.name, r.materials]));
  assert.deepEqual(count, { Bulkaroma: 2, PerfumersWorld: 1, Fraterworks: 0, Aromology: 0, "Perfumer's Apprentice": 1, Mine: 2, "Corner Shop": 2 });
  assert.equal(rows.at(-1)!.from, "materials");
});

test("an added Shopify shop is read like the built-in ones, and one that cannot be read is not", () => {
  const link = "https://www.newshop.com/products/iso-e-super?x=1";
  assert.equal(shopProduct(link), null);
  setAddedSuppliers([{ name: "New Shop", site: "https://newshop.com", reads: true }, { name: "Plain", site: "https://plain.com", reads: false }]);
  assert.deepEqual(shopProduct(link), { shop: "New Shop", page: "https://www.newshop.com/products/iso-e-super" });
  assert.equal(shopProduct("https://plain.com/products/a"), null);
  assert.equal(readableShops().at(-1), "New Shop");
  assert.equal(photoPages([link])[0].shop, "New Shop");
  assert.equal(searchLink("New Shop", "iso e"), "https://newshop.com/search?q=iso%20e");
  assert.equal(knownLayout("New Shop"), false);
});
