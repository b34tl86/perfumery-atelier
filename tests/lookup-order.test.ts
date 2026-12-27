import assert from "node:assert/strict";
import { test } from "node:test";
import type { EnrichResult } from "../src/app/actions/enrich";
import { runLookup, type Wanted } from "../src/lib/lookupOrder";
import { DEFAULT_LOOKUP, parseLookup, type LookupSettings, type SourceKey } from "../src/lib/lookupSettings";
import { Suggested } from "../src/lib/materialLookup";

const material: Wanted = { name: "Triplal", synonym: "", cas: "", link: "" };
const found = (model: string, over = {}): EnrichResult => ({ ok: true, model, sources: [], suggestion: Suggested.parse({ confidence: "high", ...over }) });
const none = (error: string): EnrichResult => ({ ok: false, error });
const order = (...keys: string[]): LookupSettings => parseLookup(JSON.stringify({ order: keys.map((k) => ({ key: k.replace("-", ""), on: !k.startsWith("-") })) }));

async function run(set: LookupSettings, answers: Partial<Record<SourceKey, EnrichResult | null>>) {
  const asked: [SourceKey, string][] = [];
  const reader = (key: SourceKey) => async (m: Wanted) => (asked.push([key, m.cas]), answers[key] ?? null);
  const res = await runLookup(set, material, { shop: reader("shop"), goodscents: reader("goodscents"), pubchem: reader("pubchem"), ai: reader("ai") });
  return { res, asked, keys: asked.map(([k]) => k) };
}

test("a damaged or empty setting is the default, with AI off", () => {
  for (const bad of [null, "", "{", "null", "[]", '{"order":5}', '{"order":[null,{"key":"x","on":true}]}', '{"order":[{"key":"ai","on":false}]}']) assert.deepEqual(parseLookup(bad), DEFAULT_LOOKUP, String(bad));
  assert.equal(DEFAULT_LOOKUP.order.find((s) => s.key === "ai")?.on, false);
  assert.deepEqual(order("pubchem", "pubchem").order.map((s) => [s.key, s.on]), [["pubchem", true], ["shop", false], ["goodscents", false], ["ai", false]]);
});

test("the first source wins, the next fills blanks, and PubChem is not needed", async () => {
  const answers = { shop: found("Shop", { synonym: "A", cas: "78-70-6" }), goodscents: found("Scents", { synonym: "B", maker: "IFF" }), pubchem: found("PubChem") };
  const a = await run(DEFAULT_LOOKUP, answers);
  assert.deepEqual(a.asked, [["shop", ""], ["goodscents", "78-70-6"]]);
  assert.deepEqual([a.res.suggestion?.synonym, a.res.suggestion?.maker, a.res.model], ["A", "IFF", "Shop and Scents"]);
  const typo = await runLookup(DEFAULT_LOOKUP, { ...material, cas: "78-70-5" }, { shop: async () => answers.shop, goodscents: async (m) => found(m.cas), pubchem: async () => null, ai: async () => null });
  assert.equal(typo.model, "Shop and 78-70-6", "a mistyped CAS number gives way to the page's");
  const b = await run(order("goodscents", "shop"), answers);
  assert.deepEqual([b.res.suggestion?.synonym, b.keys], ["B", ["goodscents", "shop"]]);
});

test("PubChem stands in when nothing was found, and fills blanks only when told to", async () => {
  assert.deepEqual((await run(DEFAULT_LOOKUP, { goodscents: none("no"), pubchem: found("PubChem") })).keys, ["shop", "goodscents", "pubchem"]);
  assert.deepEqual((await run({ ...DEFAULT_LOOKUP, pubchemFills: true }, { shop: found("Shop"), pubchem: found("PubChem") })).keys, ["shop", "goodscents", "pubchem"]);
});

test("AI is asked last and only when nothing was found, even when it is first in the list", async () => {
  const first = order("ai", "shop", "goodscents");
  assert.deepEqual((await run(first, { shop: found("Shop") })).keys, ["shop", "goodscents"]);
  assert.deepEqual((await run(first, { ai: found("Claude") })).keys, ["shop", "goodscents", "ai"]);
  assert.ok(!(await run(DEFAULT_LOOKUP, {})).keys.includes("ai"));
});

test("a doubtful page does not win over a sure one, and its warning is kept", async () => {
  const shop = found("Shop", { confidence: "low", cas: "1-1-1", notesForUser: "Check the link." });
  const sure = await run(DEFAULT_LOOKUP, { shop, goodscents: found("Scents", { maker: "IFF" }) });
  assert.deepEqual([sure.res.model, sure.res.suggestion?.confidence, sure.res.suggestion?.notesForUser], ["Scents", "high", "Check the link."]);
  assert.equal(sure.asked[1][1], "", "its CAS number is not passed on");
  const alone = await run(order("shop", "ai"), { shop });
  assert.deepEqual([alone.res.suggestion?.confidence, alone.keys], ["low", ["shop"]]);
});

test("a link only AI could read is not reported as unread", async () => {
  const set = order("shop", "ai");
  const shop = none("Your link was not read.");
  assert.equal((await run(set, { shop, ai: { ...found("Claude"), readLink: true } })).res.suggestion?.notesForUser, null);
  assert.equal((await run(set, { shop, ai: found("Claude") })).res.suggestion?.notesForUser, "Your link was not read.");
});

test("when nothing is found, every reason is given", async () => {
  assert.deepEqual((await run(DEFAULT_LOOKUP, { shop: none("Shop is shut."), goodscents: none("No page.") })).res, { ok: false, error: "Shop is shut. No page." });
  assert.match((await run(order("shop"), {})).res.error!, /Settings/);
});
