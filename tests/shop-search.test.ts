import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupplierOffer } from "../src/db/schema";
import { addFound, bestByName, matchProducts, nameTerms, productKey, readPerfumersApprentice, readPerfumersWorld, readSitemap, readSitemapIndex, sameName, searchTerms } from "../src/lib/shopSearch";

const list = (...titles: string[]) => titles.map((title) => ({ title, page: `https://x/${title}` }));
const names = (query: string, ...titles: string[]) => matchProducts(searchTerms(query), list(...titles)).map((p) => p.title);

test("each shop's own list gives names and clean links", () => {
  const index = "<loc>https://bulkaroma.com/sitemap_products_1.xml?from=1&amp;to=2</loc><loc>https://bulkaroma.com/en-us/sitemap_products_1.xml?from=1</loc><loc>https://evil.example/sitemap_products_1.xml</loc><loc>https://bulkaroma.com/sitemap_pages_1.xml</loc>";
  assert.deepEqual(readSitemapIndex(index, "https://bulkaroma.com"), ["https://bulkaroma.com/sitemap_products_1.xml?from=1&to=2"]);
  assert.deepEqual(
    readSitemap("<urlset><url><loc>https://bulkaroma.com/</loc></url><url><loc>https://bulkaroma.com/products/hedione</loc><image:title>Hedione&#174; &amp; more</image:title></url><url><loc>https://bulkaroma.com/products/clary-sage</loc></url></urlset>"),
    [{ page: "https://bulkaroma.com/products/hedione", title: "Hedione® & more" }, { page: "https://bulkaroma.com/products/clary-sage", title: "clary sage" }],
  );
  const pw = (id: string, name: string) => `<a href="view.php?pro_id=${id}" title="View" class="b"><i></i></a><div class="material-name">\n ${name} </div><a href="view.php?pro_id=${id}" class="list-view-info-icon">`;
  assert.deepEqual(readPerfumersWorld(pw("4EW1", "Iso E Super") + pw("5EW2", "Thymol")).map((p) => [p.title, p.page.slice(-4)]), [["Iso E Super", "4EW1"], ["Thymol", "5EW2"]]);
  assert.deepEqual(readPerfumersApprentice('<li><a href="/p-6120-iso-e-super-iff.aspx"><img alt="x"><h2>Iso E Super® (IFF) **</h2></a>'), [{ title: "Iso E Super® (IFF)", page: "https://shop.perfumersapprentice.com/p-6120-iso-e-super-iff.aspx" }]);
});

test("the closest name comes first and unrelated products stay out", () => {
  assert.deepEqual(names("Hedione", "Hedione HC - Firmenich", "Hedione®", "Thymol"), ["Hedione®", "Hedione HC - Firmenich"]);
  assert.deepEqual(names("IsoE Super (IFF)", "Iso E Super", "Isoeugenol"), ["Iso E Super"]);
  assert.deepEqual(names("Lavender EO", "Lavender Essential Oil", "Lavandin Essential Oil"), ["Lavender Essential Oil"]);
  assert.deepEqual(names("Thymol, Isopropyl cresol", "Isopropyl Cresol", "Thymol Crystals").sort(), ["Isopropyl Cresol", "Thymol Crystals"]);
  assert.deepEqual(names("Rose Absolute", "Rose Otto", "Jasmine Absolute"), ["Rose Otto"], "a generic word alone is no match");
  assert.deepEqual(searchTerms(" , ()"), []);
});

const hit = (shop: string, page: string) => ({ shop, page, title: "Thymol" });
const F = "https://fraterworks.com/products/thymol";
const A = "https://aromology.com/products/thymol";
const none = { amount: 0, currency: "AED" };

test("adding a link never changes a recorded price, the primary supplier, or what a material costs", () => {
  const mine: SupplierOffer[] = [{ name: "fraterworks", pricePerG: 2, sourceAmount: 20, sourceCurrency: "USD", packSizeG: 10, preferred: true }];
  const next = addFound(mine, [hit("Fraterworks", F), hit("Aromology", A)], { amount: 9, currency: "AED" });
  assert.deepEqual(next[0], { ...mine[0], url: F });
  assert.deepEqual([next.length, next[1].name, next[1].url, next[1].sourceAmount, next[1].preferred], [2, "Aromology", A, 0, false]);
  assert.equal(mine[0].url, undefined, "the list given is not altered");

  const kept = addFound([], [hit("Fraterworks", F), hit("Aromology", A)], { amount: 0.8, currency: "USD" });
  assert.deepEqual([kept[0].sourceAmount, kept[0].sourceCurrency, kept[0].packSizeG, kept[0].preferred], [0.8, "USD", 1, true], "a saved price is not wiped by its first supplier");
  assert.deepEqual([kept[1].sourceAmount, kept[1].preferred], [0, false]);
});

test("a product already in the list is not added twice, whatever region its link is for", () => {
  const rows: SupplierOffer[] = [{ name: "Fraterworks", pricePerG: 1, url: "https://www.fraterworks.com/en-us/products/thymol?variant=3" }];
  assert.equal(productKey(rows[0].url!), productKey(F));
  assert.equal(addFound(rows, [hit("Fraterworks", F)], none).length, 1);
  assert.equal(addFound(rows, [hit("Fraterworks", `${F}-crystals`)], none).length, 2, "another product from that shop is its own row");
});

test("a list's own pictures are read, each with its own product, and only from where the shop keeps them", () => {
  const entry = (img: string) => `<url><loc>https://aromology.com/products/a</loc><image:image><image:loc>${img}</image:loc><image:title>A</image:title></image:image></url>`;
  assert.equal(readSitemap(entry("https://cdn.shopify.com/s/a.jpg?v=1&amp;x=2"))[0].image, "https://cdn.shopify.com/s/a.jpg?v=1&x=2&width=400");
  assert.equal(readSitemap(entry("https://evil.example/a.jpg"))[0].image, undefined);
  const pw = (id: string, name: string, img: string) => `${img}<a href="view.php?pro_id=${id}" title="View"></a><div class="material-name">${name}</div>`;
  const [a, b, c] = readPerfumersWorld(pw("1A", "One", '<img src="images/product/One x.jpg">') + pw("2B", "Two", "") + pw("3C", "Three", '<img src="images/product/nopicture.jpg">'));
  assert.equal(a.image, "https://www.perfumersworld.com/images/product/One%20x.jpg");
  assert.deepEqual([b.image, c.image], [undefined, undefined], "never the picture of the product before");
});

test("only the very same name counts as sure", () => {
  const sure = (name: string, title: string, synonym = "") => sameName(nameTerms(name, synonym), title);
  assert.ok(sure("Hedione (Firmenich)", "Hedione® - dsm-firmenich"));
  assert.ok(sure("Lavender EO", "Lavender Oil"));
  assert.ok(sure("Iso E Super", "ISO-E Super IFF"));
  assert.ok(sure("Cedarwood Oil, Virginia", "Cedarwood Oil Virginia"));
  assert.ok(sure("DHM", "Dihydromyrcenol", "Dihydromyrcenol"));
  assert.ok(sure("Butylated Hydroxytoluene (BHT)", "Butylated Hydroxytoluene (BHT)"));
  assert.ok(sure("Allyl Heptanoate", "Allyl Heptanoate - PK-100AU"));
  assert.ok(!sure("Hedione", "Hedione HC"));
  assert.ok(!sure("Hedione", "Hedione 10% in DPG"));
  assert.ok(!sure("Rose Absolute", "Rose Oil"));
  assert.ok(!sure("Virginia Cedarwood, Oil", "Virginia"));
});

test("an exact name at a later shop beats a near one at the first, and a product without a picture is passed over", () => {
  const p = (title: string, image?: string) => ({ title, page: `https://x/${title}`, image });
  const shops = [{ shop: "Fraterworks", products: [p("Thymol Crystals", "i1"), p("Thymol")] }, { shop: "Bulkaroma", products: [p("Thymol", "i2")] }];
  const best = bestByName(["thymol"], shops)!;
  assert.deepEqual([best.hit.shop, best.hit.image, best.exact], ["Bulkaroma", "i2", true]);
  assert.equal(bestByName(["thymol"], [shops[0]])!.exact, false);
  assert.equal(bestByName(["vetiver"], shops), null);
});
