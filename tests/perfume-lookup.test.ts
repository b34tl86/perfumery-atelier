import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { failureKind } from "../src/lib/askAssistant";
import { Perfume, describePerfume, fragranticaSearch, perfumeTitle, photoMatches, photoQueries } from "../src/lib/perfumeLookup";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");

test("the title keeps the perfume and drops the shop talk", () => {
  const cases: [string, string | undefined, string][] = [
    ["Baccarat Rouge 540 Type", undefined, "Baccarat Rouge 540"],
    ["Inspired by Baccarat Rouge 540", undefined, "Baccarat Rouge 540"],
    ["Elysium (Inspired) - Luzi", "Luzi", "Elysium"],
    ["Santal 33 remake", undefined, "Santal 33"],
    ["Aventus Type v3", undefined, "Aventus"],
    ["Creed - Silver Mountain Water Formula Type", undefined, "Creed - Silver Mountain Water"],
    ["Oud Mood", undefined, "Oud Mood"],
    ["Modern Rose", undefined, "Modern Rose"],
    ["Acqua di Parma - Colonia", "Oud Al Meydan", "Acqua di Parma - Colonia"],
    ["🌿 Dior - Sauvage (Luzi) Type formula", undefined, "Dior - Sauvage"],
    ["Aventus Type - Batch B-12", undefined, "Aventus"],
    ["Type", undefined, "Type"],
  ];
  for (const [name, supplier, want] of cases) assert.equal(perfumeTitle(name, supplier), want, name);
});

test("the Fragrantica link is only a link", () => {
  assert.equal(fragranticaSearch("L'Eau & Co"), "https://www.fragrantica.com/search/?query=L'Eau%20%26%20Co");
  for (const f of [["app", "actions", "perfume.ts"], ["lib", "supplierSource.ts"], ["app", "actions", "photo.ts"]]) assert.ok(!/fragrantica|fimgs/i.test(read(...f)), `${f.at(-1)} never reads Fragrantica`);
  assert.ok(!/google_search|web_search|tools:/.test(read("app", "actions", "perfume.ts")), "the AI answers without searching the web");
});

const known = { known: true, name: "Example", brand: "House", year: 2015, family: "Amber floral", top: ["saffron", "jasmine"], heart: ["amberwood"], base: [], character: "Airy and sweet." };

test("the description says only what is known", () => {
  assert.equal(describePerfume(Perfume.parse(known)), "Example by House (2015). Amber floral.\nTop: saffron, jasmine\nHeart: amberwood\nAiry and sweet.");
  assert.equal(describePerfume(Perfume.parse({ ...known, brand: null, year: null, family: null, top: [], heart: [], character: null })), "Example.");
});

test("a busy AI and an empty allowance are told apart", () => {
  assert.equal(failureKind("The AI is very busy right now. Try again in a few minutes."), "busy");
  assert.equal(failureKind("The AI could not answer. a: Your Google (Gemini) account is out of credit or over its limit. · b: boom"), "limit");
  assert.equal(failureKind("boom"), null);
});

test("an oil's photo is checked by its contents and needs a sign-in", () => {
  const src = read("app", "actions", "photo.ts");
  const body = src.slice(src.indexOf("export async function saveOilPhoto("));
  assert.ok(body.indexOf("requireSession()") > 0 && body.includes("photoType(") && body.includes("MAX_PHOTO_BYTES"));
});

test("photos are matched by the perfume's own words, the right brand first", () => {
  assert.deepEqual(photoQueries("Parfum De Marley - Layton"), ["parfum de marley layton", "layton"]);
  assert.deepEqual(photoQueries("Santal 33"), ["santal 33"]);
  const p = (brands: string, product_name: string, image_front_url: string | undefined = `${brands}${product_name}`) => ({ brands, product_name, image_front_url });
  const found = photoMatches("Dior | Sauvage", [p("Horizon Perfumes", "Sauvage Elixir"), p("Dior", "Sauvage"), p("Dior", "J'adore"), { brands: "Dior", product_name: "Sauvage" }]);
  assert.deepEqual(found.map((f) => f.label), ["Dior, Sauvage", "Horizon Perfumes, Sauvage Elixir"]);
  assert.deepEqual(photoMatches("Giorgio Armani - Si", [p("Nivea", "Silk mousse")]), [], "part of a word is not a match");
});
