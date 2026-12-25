import assert from "node:assert/strict";
import { test } from "node:test";
import { packGrams, packsFor, pageCurrency, readPacks, shopProduct } from "../src/lib/shopPrice";

test("only product links at the three shops are read, in the region the link is for", () => {
  assert.deepEqual(shopProduct("https://bulkaroma.com/en-us/products/nagarmotha?_pos=2&_psq=Cy"), {
    shop: "Bulkaroma", page: "https://bulkaroma.com/en-us/products/nagarmotha",
  });
  assert.equal(shopProduct("https://www.fraterworks.com/collections/all/products/cypriol?variant=1")?.page, "https://www.fraterworks.com/products/cypriol");
  for (const bad of ["", "nonsense", "http://bulkaroma.com/products/a", "https://bulkaroma.com/cart.js", "https://bulkaroma.com.evil.com/products/a", "https://pellwall.com/products/a"])
    assert.equal(shopProduct(bad), null, bad);
});

test("grams are read from a pack's name, and never guessed", () => {
  assert.equal(packGrams("25g"), 25);
  assert.equal(packGrams("1Kg"), 1000);
  assert.equal(packGrams("30 grams"), 30);
  assert.equal(packGrams("1,000 g / Aluminium"), 1000);
  assert.equal(packGrams("0.5 kg"), 500);
  for (const none of ["Default Title", "500mg", "10 ml", "2 x 10g"]) assert.equal(packGrams(none), null, none);
});

const product = { title: "Cypriol", variants: [
  { title: "100g", price: 5200, available: true }, { title: "25g", price: 1691, available: false },
  { title: "Sample", price: 100, available: true }, { title: "5g", price: 0, available: true },
] };

test("packs carry their own price, smallest first, without unpriced or unsized ones", () => {
  assert.deepEqual(readPacks(product), [
    { label: "25g", grams: 25, price: 16.91, inStock: false }, { label: "100g", grams: 100, price: 52, inStock: true },
  ]);
  assert.deepEqual(readPacks({ title: "Cypriol 10g", variants: [{ title: "Default Title", price: 2400, available: true }] })[0].grams, 10);
  assert.deepEqual(readPacks({ nope: true }), []);
});

test("the price follows the grams in the row", () => {
  const packs = readPacks(product);
  assert.deepEqual(packsFor(packs, 100).map((p) => p.price), [52]);
  assert.deepEqual(packsFor(packs, undefined).length, 2);
  assert.deepEqual(packsFor(packs, 50), []);
});

test("the currency is taken only when the page quotes the same price in one currency", () => {
  const packs = readPacks(product);
  const ld = (price: string, cur: string) => `{"@type":"Offer","price":${price},"priceCurrency":"${cur}"}`;
  assert.equal(pageCurrency(ld('"16.91"', "USD"), packs), "USD");
  assert.equal(pageCurrency(ld("52.0", "USD"), packs), "USD");
  assert.equal(pageCurrency(ld("1410.5", "INR"), packs), "");
  assert.equal(pageCurrency(ld("16.91", "USD") + ld("16.91", "INR"), packs), "");
  assert.equal(pageCurrency(ld("16.91", "THB"), packs), "");
  assert.equal(pageCurrency("", packs), "");
});
