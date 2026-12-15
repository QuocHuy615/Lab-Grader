import type { ModelMetadata, ModelProvider } from "./semantic.types.js";
import { validCkeyModel, validGeminiKey } from "./model.config.js";
import { ModelProviderError } from "./model.error.js";
import {
  modelInstructions,
  modelOutputSchema,
  verificationInstructions,
} from "./gemini.provider.js";

// CKEY's documented OpenAI-compatible endpoint; never accept a user-controlled URL.
export function createCkeyProvider(options: {
  key: string;
  model: string;
  fetch?: typeof fetch;
}): ModelProvider {
  if (!validGeminiKey(options.key) || !validCkeyModel(options.model))
    throw new Error("Invalid CKEY configuration.");
  const request = options.fetch ?? fetch;
  return async (input, signal, stage) => {
    signal.throwIfAborted();
    const instructions =
      stage === "verification"
        ? `${modelInstructions}\n${verificationInstructions}`
        : modelInstructions;
    const body = JSON.stringify({
      model: options.model,
      messages: [
        {
          role: "system",
          // Some intermediary routes do not enforce response_format upstream.
          // State the same schema in the prompt; local validation remains strict.
          content:
            `${instructions} Output exactly one raw JSON object, starting with { and ` +
            "ending with }. Do not wrap it in Markdown or code fences. Match this JSON " +
            `schema: ${JSON.stringify(modelOutputSchema)}`,
        },
        { role: "user", content: JSON.stringify(input) },
      ],
      stream: false,
      n: 1,
      temperature: 0,
      max_tokens: 2048,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "constraint_review",
          strict: true,
          schema: modelOutputSchema,
        },
      },
    });
    if (Buffer.byteLength(body) > 262144)
      throw new ModelProviderError(undefined, undefined, "CKEY");
    let receivedMetadata: Partial<ModelMetadata> | undefined;
    try {
      const response = await request("https://api.xah.io/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${options.key}`,
        },
        body,
        signal,
        redirect: "error",
      });
      if (!response.ok || !response.body) {
        await response.body?.cancel();
        throw new ModelProviderError(undefined, response.status, "CKEY");
      }
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      try {
        while (true) {
          const item = await reader.read();
          if (item.done) break;
          total += item.value.byteLength;
          if (total > 262144) throw new Error();
          chunks.push(item.value);
        }
      } finally {
        await reader.cancel().catch(() => {});
        reader.releaseLock();
      }
      const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const safeString = (value: unknown) =>
        typeof value === "string" && !value.includes(options.key)
          ? value
          : undefined;
      receivedMetadata = {
        requestId: safeString(data?.id),
        model: safeString(data?.model),
        inputTokens: data?.usage?.prompt_tokens,
        // OpenAI-compatible completion_tokens already includes reasoning tokens.
        outputTokens: data?.usage?.completion_tokens,
      };
      const choice = data?.choices?.[0];
      const message = choice?.message;
      if (
        !Array.isArray(data?.choices) ||
        data.choices.length !== 1 ||
        choice?.finish_reason !== "stop" ||
        message?.role !== "assistant" ||
        typeof message.content !== "string" ||
        message.refusal != null ||
        message.tool_calls !== undefined ||
        message.function_call !== undefined
      )
        throw new Error();
      let value: unknown;
      try {
        value = JSON.parse(message.content);
      } catch {
        value = undefined;
      }
      return { value, metadata: receivedMetadata };
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof ModelProviderError) throw error;
      throw new ModelProviderError(receivedMetadata, undefined, "CKEY");
    }
  };
}
