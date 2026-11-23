import assert from "node:assert/strict";
import { test } from "node:test";
import { createGeminiProvider } from "../src/checker/gemini.provider.ts";
import { modelConfig } from "../src/checker/model.config.ts";
const input = {
  statement: "Print input",
  constraint: { constraintId: "C2", text: "Use recursion." },
  code: [{ line: 1, text: "int main(){}" }],
};
const value = {
  constraintId: "C2",
  verdict: "pass",
  evidence: [],
  reason: "Uses recursion.",
};
const response = {
  responseId: "synthetic-request",
  modelVersion: "synthetic-model",
  usageMetadata: {
    promptTokenCount: 10,
    candidatesTokenCount: 4,
    thoughtsTokenCount: 2,
  },
  candidates: [
    {
      finishReason: "STOP",
      content: { parts: [{ text: JSON.stringify(value) }] },
    },
  ],
};
test("Gemini request uses fixed HTTPS endpoint, header key, strict schema, no tools and bounded output", async () => {
  let sent;
  const provider = createGeminiProvider({
    key: "synthetic-key",
    model: "gemini-test",
    fetch: async (url, options) => {
      sent = { url, options };
      return new Response(JSON.stringify(response));
    },
  });
  const result = await provider(input, new AbortController().signal);
  assert.equal(
    sent.url,
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent",
  );
  assert.equal(sent.options.headers["x-goog-api-key"], "synthetic-key");
  assert.equal(sent.options.redirect, "error");
  const body = JSON.parse(sent.options.body);
  assert.equal(body.generationConfig.maxOutputTokens, 2048);
  assert.equal(body.generationConfig.responseMimeType, "application/json");
  assert.equal(
    body.generationConfig.responseJsonSchema.additionalProperties,
    false,
  );
  assert.equal(body.tools, undefined);
  assert.ok(!sent.options.body.includes("synthetic-key"));
  assert.deepEqual(result.value, value);
  assert.deepEqual(result.metadata, {
    requestId: "synthetic-request",
    model: "synthetic-model",
    inputTokens: 10,
    outputTokens: 6,
  });
});
for (const bad of [
  new Response("private-error", { status: 429 }),
  new Response("not JSON"),
  new Response(JSON.stringify({ ...response, candidates: [] })),
  new Response(
    JSON.stringify({
      ...response,
      candidates: [{ ...response.candidates[0], finishReason: "MAX_TOKENS" }],
    }),
  ),
  new Response("x".repeat(262145)),
])
  test("provider fails closed on error/refusal/truncation/malformed/oversize", async () => {
    const provider = createGeminiProvider({
      key: "synthetic-key",
      model: "gemini-test",
      fetch: async () => bad,
    });
    await assert.rejects(
      provider(input, new AbortController().signal),
      /Gemini response failed/,
    );
  });
test("malformed candidate JSON is returned as invalid schema input, not a provider verdict", async () => {
  const provider = createGeminiProvider({
    key: "synthetic-key",
    model: "gemini-test",
    fetch: async () =>
      new Response(
        JSON.stringify({
          ...response,
          candidates: [
            {
              finishReason: "STOP",
              content: { parts: [{ text: "not JSON" }] },
            },
          ],
        }),
      ),
  });
  assert.equal(
    (await provider(input, new AbortController().signal)).value,
    undefined,
  );
});
test("configuration defaults model off; live mode requires key and model", () => {
  assert.equal(modelConfig({}).off, true);
  assert.equal(
    modelConfig({ MODEL_OFF: "1", GEMINI_API_KEY: "unused" }).off,
    true,
  );
  for (const env of [
    { MODEL_OFF: "x" },
    { MODEL_OFF: "0" },
    { MODEL_OFF: "0", GEMINI_API_KEY: "synthetic-key" },
    { MODEL_OFF: "1", MODEL_TIMEOUT_MS: "0" },
  ])
    assert.throws(() => modelConfig(env));
  const configured = modelConfig({
    MODEL_OFF: "0",
    GEMINI_API_KEY: "synthetic-key",
    GEMINI_MODEL: "gemini-test",
  });
  assert.equal(configured.off, false);
});

test("dotted authorization-key shape passes both config and provider without changing header value", async () => {
  // Synthetic credential shape only; never use a real key in tests.
  const key = "synthetic.authorization-key";
  const config = modelConfig({
    MODEL_OFF: "0",
    GEMINI_API_KEY: key,
    GEMINI_MODEL: "gemini-test",
  });
  assert.equal(config.key, key);
  let sent;
  const provider = createGeminiProvider({
    key,
    model: "gemini-test",
    fetch: async (_url, options) => {
      sent = options.headers["x-goog-api-key"];
      return new Response(JSON.stringify(response));
    },
  });
  await provider(input, new AbortController().signal);
  assert.equal(sent, key);
});
for (const key of [
  "synthetic key",
  "synthetic\r\nheader",
  "synthetic/key",
  "x".repeat(513),
])
  test("invalid credential header shape is rejected without echoing it", () => {
    assert.throws(
      () =>
        modelConfig({
          MODEL_OFF: "0",
          GEMINI_API_KEY: key,
          GEMINI_MODEL: "gemini-test",
        }),
      /Gemini key and model/,
    );
    assert.throws(
      () => createGeminiProvider({ key, model: "gemini-test" }),
      /Invalid Gemini configuration/,
    );
  });
