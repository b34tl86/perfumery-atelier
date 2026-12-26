import { generateText, Output } from "ai";
import type { AICandidate } from "./aiWrapper";
import { Answer, type RawAnswer, type Turn } from "./formulaAssistant";

export type Asked<T> = { ok: true; answer: T; model: string } | { ok: false; error: string };
export type AskResult = Asked<RawAnswer>;

const RULES = `You advise an experienced perfumer on the formula below.
- Answer the question in plain sentences, 120 words at most. No markdown.
- Suggest at most 8 changes, only when the question calls for them. Otherwise return no changes.
- "set" and "remove" use a line ref (L1). "add" uses a material ref (M1). Never invent a ref or name a material that is not listed.
- parts are on the same scale as the sheet. Use only the strengths listed for a material; use null to keep the current one.
- Never state a cost, IFRA use or percentage that would result from your changes. The app calculates those.
- "no limit recorded" means the limit is unknown, not that the material is free to use.
- Say so when you are unsure. Your advice is a starting point for a trial on a blotter.`;

const accountOf = (label: string) =>
  label.startsWith("claude") ? "Anthropic (Claude)" : label.startsWith("gemini") ? "Google (Gemini)" : label.startsWith("gpt") ? "OpenAI (GPT)" : "AI";

const noCredit = (label: string, message: string) => {
  const account = `Your ${accountOf(label)} account`;
  if (!/credit balance/i.test(message)) return `${account} is out of credit or over its limit. Check it with the provider, then try again.`;
  const note = label.startsWith("claude") ? " A Claude subscription does not count towards this." : "";
  return `${account} has no credit. Add some on its billing page, then try again.${note}`;
};
const TOO_LONG = "The AI took too long. It may be busy: try again in a few minutes.";
const BUSY = "The AI is very busy right now. Try again in a few minutes.";

export const isBusy = (err: unknown, message: string) =>
  [503, 529].includes((err as { statusCode?: number } | null)?.statusCode ?? 0) || /high demand|overloaded/i.test(message);

const outOfCredit = (err: unknown, message: string) =>
  [402, 429].includes((err as { statusCode?: number } | null)?.statusCode ?? 0) ||
  /quota|credit balance|insufficient.{0,10}(credit|funds|balance)|billing|rate.?limit|too many requests|resource.?exhausted/i.test(message);

// Providers quote the key back in some errors: cut anything shaped like one.
const redact = (message: string) =>
  message
    .replace(/(api[ _-]?key[^:=]{0,20}[:=]\s*)[^\s&"']+/gi, "$1[hidden]")
    .replace(/\b(sk-|AIza|AQ\.)[\w.*-]+|(?<=[?&]key=)[^&\s"']+/g, "[hidden]")
    .replace(/(Bearer )[^\s"']+/gi, "$1[hidden]");

// The server stops a request at 60 seconds, so give up first.
export const ASK_LIMITS = { eachMs: 28_000, totalMs: 52_000 };

/** Tries each provider in turn. Never throws: a failure comes back as text for the owner. */
export async function askEach<T>(
  candidates: AICandidate[],
  run: (candidate: AICandidate, signal: AbortSignal) => Promise<T>,
  limits = ASK_LIMITS,
): Promise<Asked<T>> {
  if (!candidates.length) return { ok: false, error: "No AI key is saved. Add one in Settings, AI & System." };

  const total = AbortSignal.timeout(limits.totalMs);
  const failures: { text: string; plain?: string }[] = [];
  for (const [i, candidate] of candidates.entries()) {
    if (total.aborted) break;
    // The last one has nobody to leave time for.
    const signal = i === candidates.length - 1 ? total : AbortSignal.any([total, AbortSignal.timeout(limits.eachMs)]);
    try {
      return { ok: true, answer: await run(candidate, signal), model: candidate.label };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // Ask the signal, not the error: libraries wrap aborts in their own types.
      const plain = signal.aborted ? TOO_LONG : isBusy(err, message) ? BUSY : outOfCredit(err, message) ? noCredit(candidate.label, message) : undefined;
      const shown = plain ?? redact(message);
      failures.push({ text: `${candidate.label}: ${shown}`, plain });
    }
  }

  // A busy service either says so or hangs, so together they mean busy.
  if (failures.some((f) => f.plain === BUSY) && failures.every((f) => f.plain === BUSY || f.plain === TOO_LONG)) return { ok: false, error: BUSY };
  const plain = failures[0]?.plain;
  if (plain && failures.every((f) => f.plain === plain)) return { ok: false, error: plain };
  if (!failures.length) return { ok: false, error: TOO_LONG };
  return { ok: false, error: `The AI could not answer. ${failures.map((f) => f.text).join(" · ")}` };
}

/** Why nobody answered, from askEach's error. Busy comes first: that one passes in a minute. */
export function failureKind(error: string): "busy" | "limit" | null {
  if (/very busy|took too long/i.test(error)) return "busy";
  return /out of credit or over its limit|has no credit/i.test(error) ? "limit" : null;
}

/** Asks about the formula on the sheet. */
export function askAssistant(candidates: AICandidate[], sheet: string, turns: Turn[], limits = ASK_LIMITS): Promise<AskResult> {
  return askEach(
    candidates,
    async ({ model, options }, signal) => {
      const { output } = await generateText({
        model,
        output: Output.object({ schema: Answer }),
        maxRetries: 0,
        abortSignal: signal,
        providerOptions: options,
        instructions: `${RULES}\n\n${sheet}`,
        messages: turns.map((t) => ({ role: t.role, content: t.text })),
      });
      return output;
    },
    limits,
  );
}
