export interface ModelOption {
  id: string;
  name: string;
  group: string;
  badge?: string;
}

export const DEFAULT_MODEL = "google/gemini-4-hydrogen-free";

export const MODEL_OPTIONS: ModelOption[] = [
  { id: "google/gemini-4-hydrogen-free", name: "Gemini 4 Hydrogen", group: "Included", badge: "Free" },
  { id: "google/gemini-4-neon-free", name: "Gemini 4 Neon", group: "Included", badge: "Free" },
  { id: "google/gemini-4-carbon-free", name: "Gemini 4 Carbon", group: "Included", badge: "Free" },
  { id: "openai/gpt-6.2-astra", name: "GPT-6.2 Astra", group: "OpenAI" },
  { id: "openai/gpt-6.2-sol", name: "GPT-6.2 Sol", group: "OpenAI" },
  { id: "anthropic/claude-haiku-5.5", name: "Claude Haiku 5.5", group: "Anthropic" },
  { id: "anthropic/claude-sonnet-5.5", name: "Claude Sonnet 5.5", group: "Anthropic" },
  { id: "google/gemini-4-neon", name: "Gemini 4 Neon", group: "Google" },
  { id: "google/gemini-4-hydrogen", name: "Gemini 4 Hydrogen", group: "Google" },
];

const MODEL_IDS = new Set(MODEL_OPTIONS.map((model) => model.id));

/** Absent -> default; unknown -> null (the route rejects it). */
export function resolveRequestedModel(model: unknown): string | null {
  if (model === undefined || model === null || model === "") return DEFAULT_MODEL;
  return typeof model === "string" && MODEL_IDS.has(model) ? model : null;
}
