import { createCkeyProvider } from "./ckey.provider.js";
import { createGeminiProvider } from "./gemini.provider.js";

export interface ModelProviderOptions {
  provider?: "gemini" | "ckey";
  key: string;
  model: string;
  fetch?: typeof fetch;
}

export function createModelProvider(options: ModelProviderOptions) {
  if (options.provider === "ckey") return createCkeyProvider(options);
  if (options.provider !== undefined && options.provider !== "gemini")
    throw new Error("Invalid model provider.");
  return createGeminiProvider(options);
}
