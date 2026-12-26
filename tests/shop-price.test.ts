import assert from "node:assert/strict";
import { test } from "node:test";
import { packGrams, packsFor, pageCurrency, readPacks, readPagePacks, shopProduct } from "../src/lib/shopPrice";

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

const offer = (id: string, name: string, price: string, cur = "USD", cart = "Add to Cart") =>
  `<div itemprop="offers" itemscope><meta itemprop="price" content="${price}" /><meta itemprop="priceCurrency" content="${cur}"><meta itemprop="productID" content="${id}"><meta itemprop="name" content="${name}"></div><button>${cart}</button>`;

test("Perfumer's Apprentice packs sold by weight are read, for this product only", () => {
  const read = (html: string) => readPagePacks("Perfumer's Apprentice", "https://shop.perfumersapprentice.com/p-6120-iso-e-super-iff.aspx", html);
  const got = read(offer("6120", "Iso E 2g Super&#174; 1kg (2.20 lb)", "95") + offer("6120", "Iso E Super 4ml", "6") + offer("6120", "Iso E Super 50g (0.11 lb)", "17", "USD", "Sold") + offer("7", "Other 10g", "1"));
  assert.deepEqual(got, { currency: "USD", packs: [
    { label: "50g", grams: 50, price: 17, inStock: false }, { label: "1kg", grams: 1000, price: 95, inStock: true },
  ] });
  assert.equal(read(offer("6120", "A 5g", "1") + offer("6120", "A 9g", "2", "EUR")).currency, "");
  assert.deepEqual(read("<html></html>"), { packs: [], currency: "" });
});

test("a PerfumersWorld price is per gram, and follows the grams in the row", () => {
  const read = (unit: string) => readPagePacks("PerfumersWorld", "https://www.perfumersworld.com/view.php?pro_id=4EW07503",
    `<div itemprop="offers"><span itemprop="priceCurrency" content="USD">US$</span><span itemprop="price" content="2.69">2.69</span><span class="pw-price-unit">/${unit}</span><link itemprop="availability" href="http://schema.org/InStock" /></div>`);
  const { packs, currency } = read("gram");
  assert.equal(currency, "USD");
  assert.deepEqual(packsFor(packs, undefined).map((p) => [p.grams, p.price]), [[1, 2.69]]);
  assert.deepEqual(packsFor(packs, 30).map((p) => [p.label, p.grams, p.price]), [["30 g at 2.69 per gram", 30, 80.7]]);
  assert.deepEqual(read("piece").packs, []);
});
