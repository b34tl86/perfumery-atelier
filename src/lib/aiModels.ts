/** The AI models offered in Settings and beside a lookup. Safe for the browser: no keys. */
export const AI_MODELS = [
  { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash", note: "default, fast", provider: "google" },
  { id: "gemini-3.8-pro", label: "Gemini 3.8 Pro", note: "slower, more careful", provider: "google" },
  { id: "claude-opus-5-6", label: "Claude Opus 5.6", note: "most thorough Claude", provider: "anthropic" },
  { id: "claude-sonnet-5-6", label: "Claude Sonnet 5.6", note: "faster, costs less", provider: "anthropic" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", note: "fastest, lowest cost", provider: "anthropic" },
  { id: "gpt-4o", label: "GPT-4o", note: "", provider: "openai" },
  { id: "gpt-4o-mini", label: "GPT-4o Mini", note: "", provider: "openai" },
] as const;

export type AIChoice = { id: string; label: string };

export const DEFAULT_CLAUDE = "claude-opus-5-6";

/** A saved model name as one that still exists. Older saves name Claude models that never worked here. */
export const currentModel = (saved: string) =>
  AI_MODELS.some((m) => m.id === saved) || !saved.startsWith("claude") ? saved : DEFAULT_CLAUDE;
