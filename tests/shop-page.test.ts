import assert from "node:assert/strict";
import { test } from "node:test";
import type { Ingredient } from "../src/db/schema";
import { fillsFor, stillFitting } from "../src/lib/materialFill";
import { readShopInfo, readShopPage } from "../src/lib/shopInfo";
import { infoPage, lookupLink } from "../src/lib/shopPrice";

const mine = (over = {}) => ({ name: "Terrasol", synonym: "", cas: "", ...over });

test("only links to a shop the app can read count, and each keeps its address", () => {
  assert.deepEqual(infoPage("https://www.perfumersworld.com/view.php?pro_id=3WW00097"), { shop: "PerfumersWorld", page: "https://www.perfumersworld.com/view.php?pro_id=3WW00097", plain: true });
  assert.equal(infoPage("https://shop.perfumersapprentice.com/p-10505-ambrette-seed-oil.aspx")?.shop, "Perfumer's Apprentice");
  assert.equal(infoPage("https://bulkaroma.com/products/x")?.plain, false);
  for (const bad of ["", "https://www.perfumersworld.com/", "http://www.perfumersworld.com/view.php", "https://perfumersworld.com.evil.test/x", "https://example.com/products/x"]) assert.equal(infoPage(bad), null, bad);
});

test("Perfumer's Apprentice: numbers after a # and a known maker in the name", () => {
  const page = "<h1>Terrasol FCC (Bedoukian)</h1><main><p>Odor Description: Earthy, Fresh Soil, Used to enhance woody notes.</p><p>CAS # 18368-91-7</p><p>FEMA # 3491</p><p>Synonnyms: 2-Ethylfenchol, Terra</p></main>";
  const s = readShopPage("Perfumer's Apprentice", page, mine(), ["Bedoukian"]);
  assert.deepEqual([s.cas, s.fema, s.maker, s.synonym, s.confidence], ["18368-91-7", "3491", "Bedoukian", "Terra", "high"]);
  assert.equal(readShopPage("Perfumer's Apprentice", page, mine()).maker, null);
});

test("Perfumer's Apprentice: labels with the value on the next line", () => {
  const s = readShopPage("Perfumer's Apprentice", "<h1>Ambrette Seed Oil **</h1><main><p>Manufacturer</p><p>Biolandes</p><p>CAS #</p><p>8015-62-1</p><p>Country of Origin</p><p>Gathering: Ecuador, Laos, Peru</p><p>INCI</p><p>100% HIBISCUS ABELMOSCHUS SEED OIL</p></main>", mine({ name: "Ambrette Seed EO" }));
  assert.deepEqual([s.cas, s.maker, s.origin, s.synonym], ["8015-62-1", "Biolandes", "Ecuador, Laos, Peru", "Hibiscus Abelmoschus Seed Oil"]);
});

test("PerfumersWorld: blanks such as TBA stay blank", () => {
  const page = (cas: string, fema: string) => `<h1>Acetyl Isoeugenol</h1><p>Appearance</p><p>Physical State</p><p>White crystals</p><p>Flash Point</p><p>245.4</p><p>CAS No.</p><p>${cas}</p><p>FEMA</p><p>${fema}</p><p>Synonyms &amp; Uses</p><p>$SP : Isoeugenyl acetate : Acetic acid,2-methoxy</p>`;
  const s = readShopPage("PerfumersWorld", page("93-29-8", "2470"), mine({ name: "Acetyl Isoeugenol" }));
  assert.deepEqual([s.cas, s.fema, s.synonym, s.form, s.flashC], ["93-29-8", "2470", "Isoeugenyl acetate", "crystals", null]);
  const blank = readShopPage("PerfumersWorld", page("Mixture", "TBA"), mine({ name: "Acetyl Isoeugenol" }));
  assert.deepEqual([blank.cas, blank.fema], [null, null]);
});

test("a page for another material is in doubt, and one without a product is refused", () => {
  assert.equal(readShopPage("PerfumersWorld", "<h1>Rose Oxide</h1>", mine()).confidence, "low");
  assert.equal(readShopPage("PerfumersWorld", "<h1>Terrasol</h1><p>CAS No.</p><p>93-29-8</p>", mine({ cas: "18368-91-7" })).confidence, "low");
  assert.throws(() => readShopPage("PerfumersWorld", "<p>Not found</p>", mine()));
});

test("a brand is a maker only when the owner's list has it", () => {
  const maker = (vendor: string, description = "") => readShopInfo("Fraterworks", "", { title: "Terrasol", vendor, description }, mine(), ["IFF", "Symrise", "Fraterworks"]).maker;
  assert.equal(maker("iff"), "IFF");
  assert.equal(maker("Ventos"), null);
  assert.equal(maker("Fraterworks"), null);
  assert.equal(maker("My Store", "<p>Amberwood F by Symrise is a woody amber.</p>"), "Symrise");
  assert.equal(maker("My Store", "Made by Symrisex."), null);
});

test("a synonym that says nothing new is not offered", () => {
  const synonym = (others: string, name = "Aldehyde C16") => readShopInfo("Bulkaroma", `<main><p>Other Names: ${others}</p></main>`, { title: name }, mine({ name })).synonym;
  assert.equal(synonym("N/A"), null);
  assert.equal(synonym("Aldehyde C-16"), null);
  assert.equal(synonym("N/A, Strawberry aldehyde 100%"), "Strawberry aldehyde");
  assert.equal(readShopInfo("Bulkaroma", "", { title: "Terrasol", vendor: "Imported-China" }, mine()).maker, null);
});

test("a box changed since the owner looked is left alone", () => {
  const m = { id: "a", name: "A", cas: null, synonym: null, maker: null, origin: null, type: "aroma-chemical", descriptors: [], tags: [] } as unknown as Ingredient;
  const found = { ...readShopPage("PerfumersWorld", "<h1>A</h1><p>CAS No.</p><p>93-29-8</p><p>FEMA</p><p>2470</p>", mine({ name: "A" })) };
  const fills = fillsFor(m, found).filter((f) => ["cas", "fema"].includes(f.key));
  assert.deepEqual(stillFitting(m, fills).map((f) => f.key), ["cas", "fema"]);
  assert.deepEqual(stillFitting({ ...m, cas: "78-70-6", tags: ["spec:fema=1111"] }, fills), []);
});

test("a lookup reads the preferred supplier's link, or the first one the app can read", () => {
  const bulk = { url: "https://bulkaroma.com/products/x" };
  const world = { url: "https://www.perfumersworld.com/view.php?pro_id=1" };
  const other = { url: "https://example.com/a", preferred: true };
  assert.equal(lookupLink([bulk, { ...world, preferred: true }]), world.url);
  assert.equal(lookupLink([other, {}, bulk]), bulk.url);
  assert.equal(lookupLink([{ url: " " }, other]), other.url);
  assert.equal(lookupLink([]), "");
});
