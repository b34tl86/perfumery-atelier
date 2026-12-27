import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { generateText, LanguageModel, ToolSet } from "ai";
import { AI_MODELS, currentModel, DEFAULT_CLAUDE, type AIChoice } from "./aiModels";
import { openSecret } from "./totp";

export interface AIKeys {
  googleKey?: string;
  openaiKey?: string;
  anthropicKey?: string;
}

export interface AICandidate {
  model: LanguageModel;
  /** Shown to the user as "via …". */
  label: string;
  /** The provider's own web search, where it has one. */
  search?: ToolSet;
  options?: Parameters<typeof generateText>[0]["providerOptions"];
}

/** Saved keys first, then the server's own. */
const withEnv = (keys: AIKeys) => ({
  google: keys.googleKey || process.env.GOOGLE_GENERATIVE_AI_API_KEY,
  openai: keys.openaiKey || process.env.OPENAI_API_KEY,
  anthropic: keys.anthropicKey || process.env.ANTHROPIC_API_KEY,
});

/** A stored key is sealed (AES-GCM); older ones may still be plaintext, so fall back to the value itself. */
const openKey = (v: string) => (v ? openSecret(v, "atelier-apikey") ?? v : "");

/** The keys as they are saved in Settings, unsealed for use. */
export const savedKeys = (s: { googleApiKey: string; openaiApiKey: string; anthropicApiKey: string }): AIKeys => ({
  googleKey: openKey(s.googleApiKey),
  openaiKey: openKey(s.openaiApiKey),
  anthropicKey: openKey(s.anthropicApiKey),
});

/** The models that have a key, for the menu beside a lookup. */
export function aiChoices(keys: AIKeys = {}): AIChoice[] {
  const has = withEnv(keys);
  return AI_MODELS.filter((m) => has[m.provider]).map(({ id, label }) => ({ id, label }));
}

/**
 * Every configured provider, in priority order: OmniRoute first, then the one
 * the model belongs to, then the others. Callers try them in turn, so a stopped
 * local OmniRoute no longer takes the whole feature down with it.
 *
 * `only` keeps to the provider of the model named, for when the owner picked it.
 */
export function getAICandidates(modelName: string, keys: AIKeys = {}, only = false): AICandidate[] {
  const out: AICandidate[] = [];
  const omniRouteKey = process.env.OMNIROUTE_API_KEY;
  if (omniRouteKey && !only) {
    const omniRoute = createOpenAI({
      apiKey: omniRouteKey,
      baseURL: process.env.OMNIROUTE_BASE_URL || "http://127.0.0.1:20128/v1",
      name: "omniroute",
    });
    const id = process.env.OMNIROUTE_MODEL || "auto";
    out.push({ model: omniRoute.chat(id), label: `OmniRoute · ${id}` });
  }

  const has = withEnv(keys);
  const byProvider: Record<"google" | "openai" | "anthropic", AICandidate | null> = { google: null, openai: null, anthropic: null };
  const gemini = (id: string): AICandidate => {
    const google = createGoogleGenerativeAI({ apiKey: has.google });
    return { model: google(id), label: id, search: { google_search: google.tools.googleSearch({}) } };
  };
  if (has.google) byProvider.google = gemini(modelName.startsWith("gemini") ? modelName : "gemini-3.8-flash");
  if (has.openai) {
    const openai = createOpenAI({ apiKey: has.openai });
    const id = modelName.startsWith("gpt") ? modelName : "gpt-4o-mini";
    byProvider.openai = { model: openai(id), label: id, search: { web_search: openai.tools.webSearch({}) } as ToolSet };
  }
  if (has.anthropic) {
    const anthropic = createAnthropic({ apiKey: has.anthropic });
    const id = modelName.startsWith("claude") ? currentModel(modelName) : DEFAULT_CLAUDE;
    byProvider.anthropic = {
      // This package is a little newer than `ai` and types one more finish reason; the calls are the same.
      model: anthropic(id) as LanguageModel,
      label: id,
      // The newer search versions run code on every result, which is too slow for a one-minute request.
      search: { web_search: anthropic.tools.webSearch_20250305({ maxUses: 3 }) } as ToolSet,
      options: { anthropic: { effort: "low" } },
    };
  }

  const chosen = modelName.startsWith("gpt") ? "openai" : modelName.startsWith("claude") ? "anthropic" : "google";
  const others = only ? [] : (["google", "openai", "anthropic"] as const).filter((p) => p !== chosen);
  for (const p of [chosen, ...others] as const) {
    const c = byProvider[p];
    if (c) out.push(c);
  }
  // One model can be overloaded, or past its free daily limit, while another still answers on the same key.
  if (byProvider.google && (!only || chosen === "google")) {
    for (const backup of ["gemini-3.5-flash", "gemini-flash-lite-latest"]) if (byProvider.google.label !== backup) out.push(gemini(backup));
  }
  return out;
}
