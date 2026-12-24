import { generateText, Output } from "ai";
import type { AICandidate } from "./aiWrapper";
import { Answer, type RawAnswer, type Turn } from "./formulaAssistant";

export type AskResult = { ok: true; answer: RawAnswer; model: string } | { ok: false; error: string };

const RULES = `You advise an experienced perfumer on the formula below.
- Answer the question in plain sentences, 120 words at most. No markdown.
- Suggest at most 8 changes, only when the question calls for them. Otherwise return no changes.
- "set" and "remove" use a line ref (L1). "add" uses a material ref (M1). Never invent a ref or name a material that is not listed.
- parts are on the same scale as the sheet. Use only the strengths listed for a material; use null to keep the current one.
- Never state a cost, IFRA use or percentage that would result from your changes. The app calculates those.
- "no limit recorded" means the limit is unknown, not that the material is free to use.
- Say so when you are unsure. Your advice is a starting point for a trial on a blotter.`;

const NO_CREDIT = "Your AI account is out of credit or over its limit. Check it with the provider, then try again.";
const TOO_LONG = "The AI took too long. Try again, or ask a shorter question.";

const outOfCredit = (err: unknown, message: string) =>
  [402, 429].includes((err as { statusCode?: number } | null)?.statusCode ?? 0) ||
  /quota|credit balance|insufficient.{0,10}(credit|funds|balance)|billing|rate.?limit|too many requests|resource.?exhausted/i.test(message);

// The SDK gives no public way to ask a model for its key, so read the headers it would send.
async function keysOf(model: AICandidate["model"]): Promise<string[]> {
  try {
    const { config } = model as unknown as { config?: { headers?: () => Record<string, string> } };
    return Object.entries((await config?.headers?.()) ?? {})
      .filter(([name]) => /authorization|api-key/i.test(name))
      .map(([, value]) => value?.replace(/^Bearer /i, ""))
      .filter(Boolean);
  } catch {
    return [];
  }
}

// Providers quote the key back in some errors: cut the known ones, then anything shaped like one.
const redact = (message: string, keys: string[]) =>
  keys
    .reduce((text, key) => text.replaceAll(key, "[hidden]"), message)
    .replace(/(api[ _-]?key[^:=]{0,20}[:=]\s*)[^\s&"']+/gi, "$1[hidden]")
    .replace(/\b(sk-|AIza|AQ\.)[\w.*-]+|(?<=[?&]key=)[^&\s"']+/g, "[hidden]")
    .replace(/(Bearer )[^\s"']+/gi, "$1[hidden]");

/** Asks each provider in turn. Never throws: a failure comes back as text for the owner. */
export async function askAssistant(
  candidates: AICandidate[],
  sheet: string,
  turns: Turn[],
  // The server stops the request at 60 seconds, so give up first.
  limits = { eachMs: 28_000, totalMs: 52_000 },
): Promise<AskResult> {
  if (!candidates.length) return { ok: false, error: "No AI key is saved. Add one in Settings, AI & System." };

  const total = AbortSignal.timeout(limits.totalMs);
  const failures: { text: string; plain?: string }[] = [];
  for (const { model, label } of candidates) {
    if (total.aborted) break;
    const signal = AbortSignal.any([total, AbortSignal.timeout(limits.eachMs)]);
    try {
      const { output } = await generateText({
        model,
        output: Output.object({ schema: Answer }),
        maxRetries: 0,
        abortSignal: signal,
        instructions: `${RULES}\n\n${sheet}`,
        messages: turns.map((t) => ({ role: t.role, content: t.text })),
      });
      return { ok: true, answer: output, model: label };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // Ask the signal, not the error: libraries wrap aborts in their own types.
      const plain = signal.aborted ? TOO_LONG : outOfCredit(err, message) ? NO_CREDIT : undefined;
      const shown = plain === TOO_LONG ? TOO_LONG : redact(message, await keysOf(model));
      failures.push({ text: `${label}: ${shown}`, plain });
    }
  }

  const plain = failures[0]?.plain;
  if (plain && failures.every((f) => f.plain === plain)) return { ok: false, error: plain };
  if (!failures.length) return { ok: false, error: TOO_LONG };
  return { ok: false, error: `The AI could not answer. ${failures.map((f) => f.text).join(" · ")}` };
}
