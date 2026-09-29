import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";

/**
 * Returns an AI model instance based on provided API keys.
 */
export function getAIAgent(modelName: string, keys: { googleKey?: string, openaiKey?: string } = {}) {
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
