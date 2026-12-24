import assert from "node:assert/strict";
import test from "node:test";
import { lookupOnline } from "../src/lib/onlineLookup";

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
