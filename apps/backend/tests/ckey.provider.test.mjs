import assert from "node:assert/strict";
import { test } from "node:test";
import { createCkeyProvider } from "../src/checker/ckey.provider.ts";
import { ModelProviderError } from "../src/checker/model.error.ts";

const input = {
  statement: "Echo",
  constraint: { constraintId: "C2", text: "Use recursion." },
  code: [{ line: 1, text: "int main(){}" }],
};
const value = {
  constraintId: "C2",
  verdict: "pass",
  evidence: [],
  reason: "Synthetic pass",
};
const response = {
  id: "synthetic-ckey-id",
  model: "synthetic-owner/gemini-test",
  usage: {
    prompt_tokens: 10,
    completion_tokens: 6,
    completion_tokens_details: { reasoning_tokens: 2 },
  },
  choices: [
    {
      finish_reason: "stop",
      message: { role: "assistant", content: JSON.stringify(value) },
    },
  ],
};
const options = {
  key: "synthetic-ckey-key",
  model: "synthetic-owner/gemini-test",
};
const signal = () => new AbortController().signal;

test("CKEY uses fixed HTTPS chat endpoint, Bearer auth and schema without tools or streaming", async () => {
  let sent;
  const provider = createCkeyProvider({
    ...options,
    fetch: async (url, init) => {
      sent = { url, ...init };
      return Response.json(response);
    },
  });
  const result = await provider(input, signal());
  assert.equal(sent.url, "https://api.xah.io/v1/chat/completions");
  assert.equal(sent.headers.Authorization, `Bearer ${options.key}`);
  assert.equal(sent.headers["x-goog-api-key"], undefined);
  assert.equal(sent.redirect, "error");
  const body = JSON.parse(sent.body);
  assert.equal(body.model, options.model);
  assert.equal(body.stream, false);
  assert.equal(body.n, 1);
  assert.equal(body.max_tokens, 2048);
  assert.equal(body.tools, undefined);
  assert.equal(body.response_format.json_schema.strict, true);
  assert.equal(
    body.response_format.json_schema.schema.additionalProperties,
    false,
  );
  assert.match(body.messages[0].content, /untrusted data/);
  assert.match(
    body.messages[0].content,
    /Do not wrap it in Markdown or code fences/,
  );
  assert.match(body.messages[0].content, /"additionalProperties":false/);
  assert.deepEqual(JSON.parse(body.messages[1].content), input);
  assert(!sent.body.includes(options.key));
  assert.deepEqual(result.value, value);
  assert.deepEqual(result.metadata, {
    requestId: response.id,
    model: response.model,
    inputTokens: 10,
    outputTokens: 6,
  });
});

for (const [name, payload] of [
  [
    "truncated",
    {
      ...response,
      choices: [{ ...response.choices[0], finish_reason: "length" }],
    },
  ],
  [
    "filtered",
    {
      ...response,
      choices: [{ ...response.choices[0], finish_reason: "content_filter" }],
    },
  ],
  [
    "refused",
    {
      ...response,
      choices: [
        {
          ...response.choices[0],
          message: {
            ...response.choices[0].message,
            refusal: "Private refusal",
          },
        },
      ],
    },
  ],
  [
    "tools",
    {
      ...response,
      choices: [
        {
          ...response.choices[0],
          message: { ...response.choices[0].message, tool_calls: [{}] },
        },
      ],
    },
  ],
  [
    "function",
    {
      ...response,
      choices: [
        {
          ...response.choices[0],
          message: { ...response.choices[0].message, function_call: {} },
        },
      ],
    },
  ],
  [
    "extra choice",
    { ...response, choices: [...response.choices, ...response.choices] },
  ],
  ["missing choice", { ...response, choices: [] }],
])
  test(`CKEY fails closed for ${name} and retains usage`, async () => {
    const provider = createCkeyProvider({
      ...options,
      fetch: async () => Response.json(payload),
    });
    await assert.rejects(provider(input, signal()), (error) => {
      assert(error instanceof ModelProviderError);
      assert.equal(error.message, "CKEY response failed.");
      assert.equal(error.metadata.requestId, response.id);
      assert.equal(error.metadata.outputTokens, 6);
      return true;
    });
  });

for (const [name, makeResponse] of [
  [
    "quota",
    () => new Response(options.key + " private-error", { status: 429 }),
  ],
  ["malformed envelope", () => new Response("private-not-json")],
  ["oversized response", () => new Response("x".repeat(262145))],
  [
    "transport",
    () => {
      throw new Error(options.key + " private-error");
    },
  ],
])
  test(`CKEY redacts ${name} failure`, async () => {
    const provider = createCkeyProvider({
      ...options,
      fetch: async () => makeResponse(),
    });
    await assert.rejects(provider(input, signal()), (error) => {
      assert(error instanceof ModelProviderError);
      assert.equal(error.message, "CKEY response failed.");
      assert.equal(error.cause, undefined);
      assert.equal(error.metadata, undefined);
      assert.equal(error.status, name === "quota" ? 429 : undefined);
      return true;
    });
  });

test("CKEY forwards malformed decision JSON for local schema rejection", async () => {
  const provider = createCkeyProvider({
    ...options,
    fetch: async () =>
      Response.json({
        ...response,
        choices: [
          {
            finish_reason: "stop",
            message: { role: "assistant", content: "not JSON" },
          },
        ],
      }),
  });
  assert.equal((await provider(input, signal())).value, undefined);
});

test("CKEY does not silently repair Markdown-fenced output", async () => {
  const provider = createCkeyProvider({
    ...options,
    fetch: async () =>
      Response.json({
        ...response,
        choices: [
          {
            finish_reason: "stop",
            message: {
              role: "assistant",
              content: "```json\n" + JSON.stringify(value) + "\n```",
            },
          },
        ],
      }),
  });
  assert.equal((await provider(input, signal())).value, undefined);
});

test("CKEY checks request bounds and cancellation before fetch", async () => {
  let requests = 0;
  const provider = createCkeyProvider({
    ...options,
    fetch: async () => {
      requests++;
      throw new Error();
    },
  });
  await assert.rejects(
    provider({ ...input, statement: "x".repeat(262145) }, signal()),
    ModelProviderError,
  );
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(provider(input, stop.signal), { name: "AbortError" });
  assert.equal(requests, 0);
});

test("CKEY validates configuration independently of the environment loader", () => {
  for (const change of [
    { key: "bad\nkey" },
    { model: "../model" },
    { model: "gemini-test" },
  ])
    assert.throws(
      () => createCkeyProvider({ ...options, ...change }),
      /Invalid CKEY configuration/,
    );
});
