import { google } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";

/**
 * Returns an AI model instance.
 *
 * - If a Google Generative AI API key is configured, it prefers the Google Gemini model.
 * - Otherwise, if an OpenAI API key is present, it falls back to OpenAI's gpt‑4o mini (or any model you request).
 * - The `modelName` argument is passed to the underlying provider.
 */
export function getAIAgent(modelName: string) {
  const googleKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (googleKey) {
    // The google SDK can be invoked directly with the model name.
    // It will automatically pick up the API key from the environment.
    return google(modelName);
  }

  if (openaiKey) {
    // OpenAI SDK requires the key to be supplied; passing the model name works similarly.
    return openai(modelName);
  }

  throw new Error(
    "No AI provider key configured. Set GOOGLE_GENERATIVE_AI_API_KEY or OPENAI_API_KEY.",
  );
}
