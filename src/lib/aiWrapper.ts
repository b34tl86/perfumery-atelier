import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";

/**
 * Returns an AI model instance based on provided API keys.
 */
export function getAIAgent(modelName: string, keys: { googleKey?: string, openaiKey?: string } = {}) {
  const omniRouteKey = process.env.OMNIROUTE_API_KEY;

  if (omniRouteKey) {
    const omniRoute = createOpenAI({
      apiKey: omniRouteKey,
      baseURL: process.env.OMNIROUTE_BASE_URL || "http://127.0.0.1:20128/v1",
      name: "omniroute",
    });
    return omniRoute.chat(getAIAgentModelName(modelName));
  }

  const googleKey = keys.googleKey || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  const openaiKey = keys.openaiKey || process.env.OPENAI_API_KEY;

  if (modelName.startsWith("gemini") && googleKey) {
    const google = createGoogleGenerativeAI({ apiKey: googleKey });
    return google(modelName);
  }

  if (modelName.startsWith("gpt") && openaiKey) {
    const openai = createOpenAI({ apiKey: openaiKey });
    return openai(modelName);
  }

  // Fallbacks if prefix doesn't match but key exists
  if (googleKey) {
    const google = createGoogleGenerativeAI({ apiKey: googleKey });
    return google(modelName);
  }

  if (openaiKey) {
    const openai = createOpenAI({ apiKey: openaiKey });
    return openai(modelName);
  }

  throw new Error(
    "No AI provider key configured. Please set an API key in Settings.",
  );
}

export interface AICandidate {
  model: ReturnType<typeof getAIAgent>;
  /** Shown to the user as "via …". */
  label: string;
}

/**
 * Every configured provider, in priority order: OmniRoute first, then the
 * direct Google and OpenAI keys. Callers try them in turn, so a stopped local
 * OmniRoute no longer takes the whole feature down with it.
 */
export function getAICandidates(
  modelName: string,
  keys: { googleKey?: string; openaiKey?: string } = {},
): AICandidate[] {
  const out: AICandidate[] = [];
  const omniRouteKey = process.env.OMNIROUTE_API_KEY;
  if (omniRouteKey) {
    const omniRoute = createOpenAI({
      apiKey: omniRouteKey,
      baseURL: process.env.OMNIROUTE_BASE_URL || "http://127.0.0.1:20128/v1",
      name: "omniroute",
    });
    const id = process.env.OMNIROUTE_MODEL || "auto";
    out.push({ model: omniRoute.chat(id), label: `OmniRoute · ${id}` });
  }

  const googleKey = keys.googleKey || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  const openaiKey = keys.openaiKey || process.env.OPENAI_API_KEY;
  const useOpenAIFirst = modelName.startsWith("gpt") && openaiKey;
  const geminiId = modelName.startsWith("gemini") ? modelName : "gemini-3.8-flash";
  const gptId = modelName.startsWith("gpt") ? modelName : "gpt-4o-mini";
  const google = googleKey
    ? { model: createGoogleGenerativeAI({ apiKey: googleKey })(geminiId), label: geminiId }
    : null;
  const openai = openaiKey ? { model: createOpenAI({ apiKey: openaiKey })(gptId), label: gptId } : null;
  for (const c of useOpenAIFirst ? [openai, google] : [google, openai]) if (c) out.push(c);
  // One model can be overloaded while another still answers on the same key.
  const backup = "gemini-3.5-flash";
  if (googleKey && geminiId !== backup) out.push({ model: createGoogleGenerativeAI({ apiKey: googleKey })(backup), label: backup });
  return out;
}

export function getAIAgentModelName(modelName: string) {
  return process.env.OMNIROUTE_API_KEY
    ? process.env.OMNIROUTE_MODEL || "auto"
    : modelName;
}
