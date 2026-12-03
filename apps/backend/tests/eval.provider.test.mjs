import assert from "node:assert/strict";
import { test } from "node:test";
import { createEvalProvider } from "../src/checker/eval.provider.ts";
import { checkDataset } from "../src/checker/dataset.runner.ts";
import { ModelProviderError } from "../src/checker/model.error.ts";

const cases = ["one/s01", "two/s01"].map((solution) => ({
  solution,
  statement: "Echo.",
  source: "int main(){}",
  constraints: [{ constraintId: "S", text: "Use recursion." }],
}));
async function runLive(fetch, onBlocked) {
  const live = createEvalProvider(
    { key: "synthetic-key", model: "gemini-test", fetch },
    onBlocked,
  );
  const result = await checkDataset(cases, {
    off: false,
    timeoutMs: 100,
    labCallLimit: 2,
    signal: new AbortController().signal,
    canCall: live.canCall,
    provider: live.provider,
    hardCheck: async () => ({ decisions: [], semantic: ["S"] }),
    prepare: async (source) => ({ code: source }),
  });
  return { live, result };
}
for (const status of [400, 401, 403, 404, 410, 422, 429])
  test(`HTTP ${status} closes the model allowance after one real attempt`, async () => {
    let requests = 0;
    const messages = [];
    const { live, result } = await runLive(
      async () => {
        requests++;
        return new Response("private-provider-body", { status });
      },
      (s) => messages.push(s),
    );
    assert.equal(requests, 1);
    assert.equal(result.calls.length, 1);
    assert.equal(live.blockedStatus(), status);
    assert.deepEqual(messages, [status]);
    assert.deepEqual(
      result.predictions.map((p) => p.verdict),
      ["unsure", "unsure"],
    );
    assert.deepEqual(
      result.report.decisions.map((d) => d.reason),
      ["provider-error", "call-limit"],
    );
    assert(!JSON.stringify(result).includes("private-provider-body"));
  });
test("a transient HTTP failure does not pretend the provider is permanently blocked", async () => {
  let requests = 0;
  const { live, result } = await runLive(async () => {
    requests++;
    return new Response("private", { status: 503 });
  });
  assert.equal(requests, 2);
  assert.equal(result.calls.length, 2);
  assert.equal(live.blockedStatus(), undefined);
});
test("a truncated response stays unsure but retains real response metadata", async () => {
  const { result } = await runLive(
    async () =>
      new Response(
        JSON.stringify({
          responseId: "synthetic-id",
          modelVersion: "gemini-test",
          usageMetadata: {
            promptTokenCount: 10,
            candidatesTokenCount: 0,
            thoughtsTokenCount: 20,
          },
          candidates: [
            {
              finishReason: "MAX_TOKENS",
              content: { parts: [{ text: "truncated" }] },
            },
          ],
        }),
      ),
  );
  assert(result.predictions.every((p) => p.verdict === "unsure"));
  assert(result.calls.every((c) => c.outcome === "provider-error"));
  assert.deepEqual(result.calls[0].metadata, {
    requestId: "synthetic-id",
    model: "gemini-test",
    inputTokens: 10,
    outputTokens: 20,
  });
});
for (const provider of ["gemini", "ckey"])
  test(`${provider} uses a fresh system prompt and unchanged input for verification`, async () => {
    const requests = [];
    const live = createEvalProvider({
      provider,
      key: "synthetic-key",
      model:
        provider === "ckey" ? "synthetic-owner/gemini-test" : "gemini-test",
      fetch: async (_url, init) => {
        const body = JSON.parse(init.body);
        requests.push(
          provider === "ckey"
            ? {
                system: body.messages[0].content,
                input: body.messages[1].content,
              }
            : {
                system: body.systemInstruction.parts[0].text,
                input: body.contents[0].parts[0].text,
              },
        );
        const verification = requests.length === 2;
        const content = JSON.stringify({
          constraintId: "S",
          verdict: verification ? "pass" : "violation",
          evidence: verification ? [] : [{ line: 1, text: cases[0].source }],
          reason: "Synthetic decision.",
        });
        const id = `synthetic-${requests.length}`;
        return Response.json(
          provider === "ckey"
            ? {
                id,
                choices: [
                  {
                    finish_reason: "stop",
                    message: { role: "assistant", content },
                  },
                ],
              }
            : {
                responseId: id,
                candidates: [
                  {
                    finishReason: "STOP",
                    content: { parts: [{ text: content }] },
                  },
                ],
              },
        );
      },
    });
    const result = await checkDataset([cases[0]], {
      off: false,
      timeoutMs: 100,
      labCallLimit: 2,
      signal: new AbortController().signal,
      canCall: live.canCall,
      provider: live.provider,
      hardCheck: async () => ({ decisions: [], semantic: ["S"] }),
      prepare: async (source) => ({ code: source }),
    });
    assert.equal(requests.length, 2);
    assert.equal(requests[0].input, requests[1].input);
    assert.doesNotMatch(requests[0].system, /Perform a fresh review/);
    assert.match(requests[1].system, /Perform a fresh review/);
    assert.equal(result.predictions[0].verdict, "unsure");
    assert.deepEqual(
      result.calls.map(({ metadata }) => metadata.requestId),
      ["synthetic-1", "synthetic-2"],
    );
  });

test("provider errors never echo an HTTP error body or key", async () => {
  const live = createEvalProvider({
    key: "synthetic-key",
    model: "gemini-test",
    fetch: async () =>
      new Response("synthetic-key private-error", { status: 404 }),
  });
  await assert.rejects(
    live.provider(
      {
        statement: "x",
        constraint: { constraintId: "S", text: "x" },
        code: [],
      },
      new AbortController().signal,
    ),
    (error) => {
      assert(error instanceof ModelProviderError);
      assert.equal(error.status, 404);
      assert.equal(error.message, "Gemini response failed.");
      assert.equal(error.metadata, undefined);
      return true;
    },
  );
});
