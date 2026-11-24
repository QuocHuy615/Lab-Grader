import assert from "node:assert/strict";
import { test } from "node:test";
import { modelConfig } from "../src/checker/model.config.ts";
import { createModelProvider } from "../src/checker/model.provider.ts";
import { createEvalProvider } from "../src/checker/eval.provider.ts";
import { checkDataset } from "../src/checker/dataset.runner.ts";

const input = {
  statement: "Echo",
  constraint: { constraintId: "S", text: "Use recursion." },
  code: [],
};

test("shared model factory routes CKEY and Gemini configurations to their own endpoint and auth", async () => {
  for (const provider of ["gemini", "ckey"]) {
    const config = modelConfig({
      MODEL_OFF: "0",
      MODEL_PROVIDER: provider,
      GEMINI_API_KEY: "synthetic-google",
      GEMINI_MODEL: "gemini-test",
      CKEY_API_KEY: "synthetic-ckey",
      CKEY_MODEL: "synthetic-owner/gemini-test",
    });
    let sent;
    const live = createModelProvider({
      ...config,
      key: config.key,
      model: config.model,
      fetch: async (url, init) => {
        sent = { url, ...init };
        return new Response(null, { status: 401 });
      },
    });
    await assert.rejects(live(input, new AbortController().signal));
    assert.equal(
      sent.url,
      provider === "ckey"
        ? "https://api.xah.io/v1/chat/completions"
        : "https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent",
    );
    assert.equal(
      sent.headers.Authorization,
      provider === "ckey" ? "Bearer synthetic-ckey" : undefined,
    );
    assert.equal(
      sent.headers["x-goog-api-key"],
      provider === "gemini" ? "synthetic-google" : undefined,
    );
  }
  assert.throws(
    () =>
      createModelProvider({
        provider: "unknown",
        key: "synthetic",
        model: "gemini-test",
      }),
    /Invalid model provider/,
  );
});

test("CKEY permanent rejection stops the dataset after one attempt, retaining output and no error body", async () => {
  let calls = 0;
  const blocked = [];
  const live = createEvalProvider(
    {
      provider: "ckey",
      key: "synthetic-ckey",
      model: "synthetic-owner/gemini-test",
      fetch: async () => {
        calls++;
        return new Response("private-error", { status: 404 });
      },
    },
    (status) => blocked.push(status),
  );
  const result = await checkDataset(
    ["one/s01", "two/s01"].map((solution) => ({
      solution,
      statement: "Echo",
      source: "int main(){}",
      constraints: [input.constraint],
    })),
    {
      off: false,
      timeoutMs: 500,
      labCallLimit: 2,
      signal: new AbortController().signal,
      provider: live.provider,
      canCall: live.canCall,
      prepare: async (source) => ({ code: source }),
      hardCheck: async () => ({ decisions: [], semantic: ["S"] }),
    },
  );
  assert.equal(calls, 1);
  assert.deepEqual(blocked, [404]);
  assert.equal(live.blockedStatus(), 404);
  assert.equal(result.calls.length, 1);
  assert.deepEqual(
    result.report.decisions.map((x) => x.reason),
    ["provider-error", "call-limit"],
  );
  assert(result.predictions.every((x) => x.verdict === "unsure"));
  assert(!JSON.stringify(result).includes("private-error"));
});

test("CKEY model-off dataset never constructs or calls a live provider", async () => {
  const config = modelConfig({
    MODEL_PROVIDER: "ckey",
    CKEY_API_KEY: "invalid unused",
  });
  const result = await checkDataset(
    [
      {
        solution: "one/s01",
        statement: "Echo",
        source: "int main(){}",
        constraints: [input.constraint],
      },
    ],
    {
      ...config,
      signal: new AbortController().signal,
      provider: async () => {
        assert.fail("Unexpected network call");
      },
      prepare: async () => {
        assert.fail("Unexpected model preparation");
      },
      hardCheck: async () => ({ decisions: [], semantic: ["S"] }),
    },
  );
  assert.equal(result.calls.length, 0);
  assert.equal(result.report.decisions[0].reason, "model-off");
});
