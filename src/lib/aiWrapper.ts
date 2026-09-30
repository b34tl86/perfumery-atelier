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

export function getAIAgentModelName(modelName: string) {
  return process.env.OMNIROUTE_API_KEY
    ? process.env.OMNIROUTE_MODEL || "auto"
    : modelName;
}
