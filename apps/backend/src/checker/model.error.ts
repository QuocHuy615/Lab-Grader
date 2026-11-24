import type { ModelMetadata } from "./semantic.types.js";

// Contains only selected response metadata, never a key, body or provider message.
export class ModelProviderError extends Error {
  constructor(
    public readonly metadata?: Partial<ModelMetadata>,
    public readonly status?: number,
  ) {
    super("Gemini response failed.");
    this.name = "ModelProviderError";
  }
}
