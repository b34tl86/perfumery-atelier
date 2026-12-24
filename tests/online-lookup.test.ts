import assert from "node:assert/strict";
import test from "node:test";
import { lookupOnline, typeFrom } from "../src/lib/onlineLookup";

/** Wikipedia offers one article; PubChem knows nothing. */
async function lookupWith(name: string, title: string) {
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes("opensearch")) return Response.json([name, [title]]);
    if (url.includes("page/summary")) return Response.json({ type: "standard", extract: `${title} is something.` });
    return new Response("", { status: 404 });
  }) as typeof fetch;
  try {
    return await lookupOnline(name);
  } finally {
    globalThis.fetch = real;
  }
}

test("a Wikipedia article about something else is never used", async () => {
  for (const [name, title] of [["Adoxal", "Adolf Hitler"], ["Veraspice", "Verasper"], ["Peonile", "Peony"], ["Musk", "Musketeer"]])
    assert.equal(await lookupWith(name, title), null, `${name} → ${title}`);
});

test("the article named after the material is used, however it is punctuated", async () => {
  for (const [name, title] of [["iso e super", "Iso E Super"], ["Beta Ionone", "Beta-Ionone"], ["Civet", "Civet (perfumery)"]])
    assert.match((await lookupWith(name, title))?.description ?? "", /is something/, `${name} → ${title}`);
});

test("a busy PubChem is asked again, and what is still missing is said", async () => {
  const real = globalThis.fetch;
  let busyFor = 1;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes("wikipedia")) return new Response("", { status: 404 });
    if (url.includes("/cids/")) return busyFor-- > 0 ? new Response("", { status: 503 }) : Response.json({ IdentifierList: { CID: [7] } });
    if (url.includes("/synonyms/")) return Response.json({ InformationList: { Information: [{ Synonym: ["78-70-6"] }] } });
    if (url.includes("heading=Solubility")) return new Response("", { status: 503 });
    return new Response("", { status: 404 });
  }) as typeof fetch;
  try {
    const found = await lookupOnline("Linalool", 1);
    assert.equal(found?.cas, "78-70-6");
    assert.match(found?.notesForUser ?? "", /PubChem was busy, so some details may be missing/);
  } finally {
    globalThis.fetch = real;
  }
});

test("an aroma chemical whose name ends in alcohol is not a solvent", () => {
  assert.equal(typeFrom("Phenethyl Alcohol", true), "aroma-chemical");
  assert.equal(typeFrom("Cinnamic alcohol", true), "aroma-chemical");
  for (const name of ["Alcohol 96%", "Perfumer's Alcohol", "Ethanol", "DPG"]) assert.equal(typeFrom(name, true), "solvent", name);
});
