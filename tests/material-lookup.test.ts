import assert from "node:assert/strict";
import test from "node:test";
import { MockLanguageModelV4 } from "ai/test";
import type { AICandidate } from "../src/lib/aiWrapper";
import { askAboutMaterial, readSuggestion } from "../src/lib/materialLookup";

type Generate = Extract<NonNullable<ConstructorParameters<typeof MockLanguageModelV4>[0]>["doGenerate"], (...a: never[]) => unknown>;
type Content = Awaited<ReturnType<Generate>>["content"];

const answers = (content: Content): Awaited<ReturnType<Generate>> => ({
  content,
  finishReason: { unified: "stop", raw: undefined },
  usage: {
    inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
    outputTokens: { total: 1, text: 1, reasoning: undefined },
  },
  warnings: [],
});
const text = (value: unknown): Content[number] => ({ type: "text", text: JSON.stringify(value) });
const link = (url: string, title: string): Content[number] => ({ type: "source", sourceType: "url", id: url, url, title });
const search = { web_search: { type: "provider", isProviderExecuted: true, id: "test.web_search", args: {} } } as unknown as AICandidate["search"];
const ai = (doGenerate: Generate) => {
  const model = new MockLanguageModelV4({ doGenerate });
  return { model: model as AICandidate["model"], label: "test", search, calls: model.doGenerateCalls };
};
const about = { subject: "Triplal", signal: new AbortController().signal };

test("the physical and safety figures are read", () => {
  const s = readSuggestion(JSON.stringify({ fema: "FEMA 2347", sg: 0.935, ri: 1.473, flashC: 78, form: "Liquid", subFamily: "Leafy", allergens: ["citral", "Linalool", "made-up"] }));
  assert.deepEqual([s.fema, s.sg, s.ri, s.flashC, s.form, s.subFamily, s.allergens], ["2347", 0.935, 1.473, 78, "liquid", "leafy", ["citral", "linalool"]]);
});

test("figures that cannot be right are dropped, and so is a CAS with a wrong check digit", () => {
  const s = readSuggestion(JSON.stringify({ fema: "unknown", sg: 935, ri: 14.7, flashC: 9000, form: "goo", cas: "68039-49-7" }));
  assert.deepEqual([s.fema, s.sg, s.ri, s.flashC, s.form, s.cas], [null, null, null, null, null, null]);
  assert.equal(readSuggestion('{"cas":"68039-49-6"}').cas, "68039-49-6");
});

test("a lookup searches the web and brings back its sources, each once and only web links", async () => {
  const one = ai(async () => answers([link("https://a.test/x", "Data sheet"), link("https://a.test/x", "Data sheet"), link("javascript:alert(1)", "bad"), text({ maker: "IFF" })]));
  const found = await askAboutMaterial(one, about);
  assert.equal(found.suggestion.maker, "IFF");
  assert.deepEqual(found.sources, [{ title: "Data sheet", url: "https://a.test/x" }]);
  assert.equal(found.fromMemory, false);
  assert.equal(one.calls[0].tools?.length, 1);
});

test("when the web search is refused the AI still answers, and says it is from memory", async () => {
  const one = ai(async (options) => {
    if (options.tools?.length) throw new Error("web search is not enabled");
    return answers([text({ maker: "IFF" })]);
  });
  const found = await askAboutMaterial(one, about);
  assert.equal(found.suggestion.maker, "IFF");
  assert.equal(found.fromMemory, true);
  assert.equal(one.calls.length, 2);
});

test("a busy AI is not asked twice", async () => {
  const one = ai(async () => {
    throw new Error("This model is currently experiencing high demand.");
  });
  await assert.rejects(askAboutMaterial(one, about), /high demand/);
  assert.equal(one.calls.length, 1);
});

test("a chosen product page is read instead of searching", async () => {
  const one = ai(async () => answers([text({ maker: "IFF" })]));
  const page = { title: "Triplal", url: "https://shop.test/triplal", text: "Made by IFF" };
  const found = await askAboutMaterial(one, { ...about, page });
  assert.ok(!one.calls[0].tools?.length);
  assert.deepEqual(found.sources, [{ title: "Triplal", url: "https://shop.test/triplal" }]);
  assert.equal(found.fromMemory, false);
});
