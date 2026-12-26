import assert from "node:assert/strict";
import test from "node:test";
import { MockLanguageModelV4 } from "ai/test";
import { aiChoices, getAICandidates, type AICandidate } from "../src/lib/aiWrapper";
import { askAssistant } from "../src/lib/askAssistant";
import type { Turn } from "../src/lib/formulaAssistant";

type Generate = Extract<NonNullable<ConstructorParameters<typeof MockLanguageModelV4>[0]>["doGenerate"], (...a: never[]) => unknown>;

const answer = { reply: "Lift the top.", changes: [] };
const says = (text: string): Generate => async () => ({
  content: [{ type: "text", text }],
  finishReason: { unified: "stop", raw: undefined },
  usage: {
    inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
    outputTokens: { total: 1, text: 1, reasoning: undefined },
  },
  warnings: [],
});
const good = says(JSON.stringify(answer));
const fails = (message: string): Generate => async () => {
  throw new Error(message);
};
const hangs: Generate = ({ abortSignal }) =>
  new Promise((_, reject) => {
    // A pending promise alone does not keep node alive, and AbortSignal.timeout does not either.
    const alive = setInterval(() => {}, 1000);
    abortSignal?.addEventListener("abort", () => {
      clearInterval(alive);
      reject(abortSignal.reason);
    });
  });

const mock = (label: string, doGenerate: Generate) => {
  const model = new MockLanguageModelV4({ doGenerate });
  return { model: model as AICandidate["model"], label, calls: model.doGenerateCalls };
};
const ask: Turn[] = [{ role: "user", text: "Why is it flat?" }];
const errorOf = async (...args: Parameters<typeof askAssistant>) => {
  const result = await askAssistant(...args);
  assert.equal(result.ok, false);
  return result.ok ? "" : result.error;
};

const NO_CREDIT = "Your AI account is out of credit or over its limit. Check it with the provider, then try again.";
const TOO_LONG = "The AI took too long. It may be busy: try again in a few minutes.";
const BUSY = "The AI is very busy right now. Try again in a few minutes.";

test("the first provider that answers is used and named", async () => {
  const result = await askAssistant([mock("one", fails("quota exceeded")), mock("two", good)], "SHEET", ask);
  assert.deepEqual(result, { ok: true, answer, model: "two" });
});

test("an answer in the wrong shape moves on to the next provider", async () => {
  const result = await askAssistant([mock("one", says('{"reply":1}')), mock("two", good)], "SHEET", ask);
  assert.equal(result.ok && result.model, "two");
});

test("no key says where to add one", async () => {
  assert.equal(await errorOf([], "SHEET", ask), "No AI key is saved. Add one in Settings, AI & System.");
});

test("running out of credit is said plainly", async () => {
  assert.equal(await errorOf([mock("one", fails("quota exceeded"))], "SHEET", ask), NO_CREDIT);
});

test("a refusal over money names the company, and tells no credit from a limit", async () => {
  const low = fails("Your credit balance is too low to access the Anthropic API.");
  assert.equal(
    await errorOf([mock("claude-sonnet-5-6", low)], "SHEET", ask),
    "Your Anthropic (Claude) account has no credit. Add some on its billing page, then try again. A Claude subscription does not count towards this.",
  );
  // Two models on one account are one problem.
  assert.equal(
    await errorOf([mock("gemini-3.8-flash", fails("quota exceeded")), mock("gemini-3.5-flash", fails("quota exceeded"))], "SHEET", ask),
    "Your Google (Gemini) account is out of credit or over its limit. Check it with the provider, then try again.",
  );
});

test("a busy provider is said plainly", async () => {
  const busy = fails("This model is currently experiencing high demand. Please try again later.");
  assert.equal(await errorOf([mock("one", busy), mock("two", busy)], "SHEET", ask), BUSY);
  assert.equal(await errorOf([mock("one", busy), mock("two", fails("boom"))], "SHEET", ask), `The AI could not answer. one: ${BUSY} · two: boom`);
});

test("one busy and one slow provider still give one plain message", async () => {
  const error = await errorOf([mock("one", fails("high demand")), mock("two", hangs)], "SHEET", ask, { eachMs: 30, totalMs: 60 });
  assert.equal(error, BUSY);
});

test("a second Gemini model stands by when the first is busy, after any other provider", () => {
  const saved = { ...process.env };
  for (const k of ["OMNIROUTE_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY"]) delete process.env[k];
  try {
    const labels = (model: string, keys: Parameters<typeof getAICandidates>[1]) => getAICandidates(model, keys).map((c) => c.label);
    assert.deepEqual(labels("gemini-3.8-flash", { googleKey: "g" }), ["gemini-3.8-flash", "gemini-3.5-flash", "gemini-flash-lite-latest"]);
    assert.deepEqual(labels("gemini-3.8-flash", { googleKey: "g", openaiKey: "o" }), ["gemini-3.8-flash", "gpt-4o-mini", "gemini-3.5-flash", "gemini-flash-lite-latest"]);
    assert.deepEqual(labels("gemini-3.5-flash", { googleKey: "g" }), ["gemini-3.5-flash", "gemini-flash-lite-latest"]);
    assert.deepEqual(labels("gpt-4o", { openaiKey: "o" }), ["gpt-4o"]);
    // Claude goes first when it is the one chosen in Settings, and an old saved name means the current model.
    assert.deepEqual(labels("claude-sonnet-5-6", { googleKey: "g", anthropicKey: "a" }), ["claude-sonnet-5-6", "gemini-3.8-flash", "gemini-3.5-flash", "gemini-flash-lite-latest"]);
    assert.deepEqual(labels("claude-3.5-sonnet", { anthropicKey: "a" }), ["claude-opus-5-6"]);
    assert.deepEqual(labels("gemini-3.8-flash", { googleKey: "g", anthropicKey: "a" }), ["gemini-3.8-flash", "claude-opus-5-6", "gemini-3.5-flash", "gemini-flash-lite-latest"]);
    // Picked for one lookup: nobody else answers in its place, OmniRoute included.
    process.env.OMNIROUTE_API_KEY = "r";
    const picked = (model: string, keys: Parameters<typeof getAICandidates>[1]) => getAICandidates(model, keys, true).map((c) => c.label);
    assert.deepEqual(picked("claude-haiku-5-5", { googleKey: "g", anthropicKey: "a" }), ["claude-haiku-5-5"]);
    assert.deepEqual(picked("gemini-3.8-pro", { googleKey: "g", anthropicKey: "a" }), ["gemini-3.8-pro", "gemini-3.5-flash", "gemini-flash-lite-latest"]);
    assert.deepEqual(picked("claude-opus-5-6", { googleKey: "g" }), []);
    delete process.env.OMNIROUTE_API_KEY;
    assert.deepEqual(aiChoices({ anthropicKey: "a" }).map((m) => m.id), ["claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5"]);
    assert.deepEqual(aiChoices({}), []);
  } finally {
    Object.assign(process.env, saved);
  }
});

test("a provider that hangs is given up on", async () => {
  const limits = { eachMs: 30, totalMs: 60 };
  assert.equal(await errorOf([mock("one", hangs)], "SHEET", ask, limits), TOO_LONG);
});

test("a provider that hangs leaves time for the next one", async () => {
  const result = await askAssistant([mock("one", hangs), mock("two", good)], "SHEET", ask, { eachMs: 30, totalMs: 1000 });
  assert.equal(result.ok && result.model, "two");
});

test("the last provider may use all the time that is left", async () => {
  // Answers after 120 ms, unless it is cut off first.
  const slow: Generate = (options) => Promise.race([hangs(options), new Promise((r) => setTimeout(r, 120)).then(() => good(options))]);
  const result = await askAssistant([mock("one", hangs), mock("two", slow)], "SHEET", ask, { eachMs: 30, totalMs: 2000 });
  assert.equal(result.ok && result.model, "two");
});

test("a timeout among other failures is said plainly too", async () => {
  const error = await errorOf([mock("one", hangs), mock("two", fails("boom"))], "SHEET", ask, { eachMs: 30, totalMs: 1000 });
  assert.equal(error, `The AI could not answer. one: ${TOO_LONG} · two: boom`);
});

test("once the total time is used up no other provider is started", async () => {
  const second = mock("two", good);
  assert.equal(await errorOf([mock("one", hangs), second], "SHEET", ask, { eachMs: 1000, totalMs: 30 }), TOO_LONG);
  assert.equal(second.calls.length, 0);
});

test("different failures are all listed", async () => {
  const error = await errorOf([mock("one", fails("quota exceeded")), mock("two", fails("boom"))], "SHEET", ask);
  assert.equal(error, "The AI could not answer. one: Your AI account is out of credit or over its limit. Check it with the provider, then try again. · two: boom");
});

test("an API key never reaches the error text", async () => {
  const message = "Incorrect API key provided: sk-proj-abc***xyz. https://x.test/v1?key=AIzaSyFAKE123&a=1 Bearer tok.FAKE";
  const error = await errorOf([mock("one", fails(message))], "SHEET", ask);
  assert.doesNotMatch(error, /sk-proj|xyz|AIza|FAKE/);
  assert.match(error, /Incorrect API key/);
});

test("a bearer token is cut whatever its capitals", async () => {
  assert.doesNotMatch(await errorOf([mock("one", fails("header was bearer tok.FAKE"))], "SHEET", ask), /FAKE/);
});

test("the question and the earlier turns reach the model", async () => {
  const one = mock("one", good);
  const turns: Turn[] = [
    { role: "user", text: "first question" },
    { role: "assistant", text: "first reply" },
    { role: "user", text: "new question" },
  ];
  await askAssistant([one], "THE SHEET TEXT", turns);
  const prompt = JSON.stringify(one.calls[0].prompt);
  for (const text of ["THE SHEET TEXT", "first question", "first reply", "new question"]) assert.ok(prompt.includes(text), text);
});
