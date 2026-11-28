import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { createGeminiProvider } from "../src/checker/gemini.provider.ts";
import { createSemanticChecker } from "../src/checker/semantic.service.ts";

test("Gemini HTTP stand-in exercises serialization, 429 and stalled response body with no provider network", async () => {
  let mode = "ok";
  const seen = [];
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const bytes of req) chunks.push(bytes);
    seen.push({
      url: req.url,
      headers: req.headers,
      body: JSON.parse(Buffer.concat(chunks).toString()),
    });
    if (mode === "429") {
      res.writeHead(429);
      res.end("synthetic quota error");
      return;
    }
    if (mode === "stall") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.write('{"candidates":');
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        responseId: "synthetic-http",
        modelVersion: "gemini-test",
        candidates: [
          {
            finishReason: "STOP",
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    constraintId: "C2",
                    verdict: "pass",
                    evidence: [],
                    reason: "Synthetic pass",
                  }),
                },
              ],
            },
          },
        ],
      }),
    );
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const provider = createGeminiProvider({
      key: "synthetic-key",
      model: "gemini-test",
      fetch: async (url, options) => {
        const target = new URL(url);
        assert.equal(
          target.origin,
          "https://generativelanguage.googleapis.com",
        );
        return fetch(base + target.pathname, options);
      },
    });
    const context = {
      statement: "Echo",
      source: "int main(){}",
      constraints: [{ constraintId: "C2", text: "Use recursion." }],
      identities: [],
    };
    for (const [next, reason] of [
      ["ok", "model-decision"],
      ["429", "provider-error"],
      ["stall", "timeout"],
    ]) {
      mode = next;
      const result = await createSemanticChecker({
        off: false,
        timeoutMs: 200,
        prepare: async () => ({ code: context.source }),
        reserve: async () => true,
        provider,
      })(
        context,
        { decisions: [], semantic: ["C2"] },
        new AbortController().signal,
      );
      assert.equal(result.decisions[0].reason, reason);
    }
    assert.equal(seen.length, 3);
    assert.equal(seen[0].headers["x-goog-api-key"], "synthetic-key");
    assert.equal(seen[0].url, "/v1beta/models/gemini-test:generateContent");
    assert.equal(
      JSON.parse(seen[0].body.contents[0].parts[0].text).constraint
        .constraintId,
      "C2",
    );
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
