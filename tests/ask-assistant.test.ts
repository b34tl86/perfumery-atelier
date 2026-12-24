import assert from "node:assert/strict";
import test from "node:test";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { MockLanguageModelV4 } from "ai/test";
import type { AICandidate } from "../src/lib/aiWrapper";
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
const TOO_LONG = "The AI took too long. Try again, or ask a shorter question.";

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

test("a provider that hangs is given up on", async () => {
  const limits = { eachMs: 30, totalMs: 60 };
  assert.equal(await errorOf([mock("one", hangs)], "SHEET", ask, limits), TOO_LONG);
});

test("a provider that hangs leaves time for the next one", async () => {
  const result = await askAssistant([mock("one", hangs), mock("two", good)], "SHEET", ask, { eachMs: 30, totalMs: 1000 });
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
  assert.equal(error, "The AI could not answer. one: quota exceeded · two: boom");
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

test("the candidate's own key is cut even when nothing marks it as one", async () => {
  // The stand-in fetch quotes the key back, so no request leaves the machine.
  const echo = (key: string) => async () => {
    throw new Error(`rejected ${key} here`);
  };
  const candidates: AICandidate[] = [
    { label: "openai", model: createOpenAI({ apiKey: "plain-one-123", fetch: echo("plain-one-123") }).chat("m") },
    { label: "google", model: createGoogleGenerativeAI({ apiKey: "plain-two-456", fetch: echo("plain-two-456") })("m") },
  ];
  const error = await errorOf(candidates, "SHEET", ask);
  assert.doesNotMatch(error, /plain-(one|two)/);
  assert.match(error, /rejected \[hidden\] here/);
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
