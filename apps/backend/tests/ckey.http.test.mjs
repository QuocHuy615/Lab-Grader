import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { createCkeyProvider } from "../src/checker/ckey.provider.ts";
import { createSemanticChecker } from "../src/checker/semantic.service.ts";

test("CKEY HTTP stand-in exercises auth, schema/evidence guards, quota, and body timeout", async () => {
  let mode = "ok";
  const seen = [];
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const bytes of req) chunks.push(bytes);
    seen.push({
      path: req.url,
      headers: req.headers,
      body: JSON.parse(Buffer.concat(chunks).toString()),
    });
    if (mode === "quota") {
      res.writeHead(429);
      res.end("private synthetic error");
      return;
    }
    if (mode === "stall") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.write('{"choices":');
      return;
    }
    const decision = {
      constraintId: "S",
      verdict: "pass",
      evidence: [],
      reason: "Synthetic pass",
    };
    if (mode === "schema") decision.grade = 10;
    if (mode === "evidence") {
      decision.verdict = "violation";
      decision.evidence = [{ line: 1, text: "invented code" }];
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        id: "synthetic-id",
        model: "synthetic-owner/gemini-test",
        usage: { prompt_tokens: 10, completion_tokens: 6 },
        choices: [
          {
            finish_reason: "stop",
            message: { role: "assistant", content: JSON.stringify(decision) },
          },
        ],
      }),
    );
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const provider = createCkeyProvider({
      key: "synthetic-key",
      model: "synthetic-owner/gemini-test",
      fetch: async (url, init) => {
        const target = new URL(url);
        assert.equal(target.origin, "https://api.xah.io");
        return fetch(
          `http://127.0.0.1:${server.address().port}${target.pathname}`,
          init,
        );
      },
    });
    for (const [scenario, expected] of [
      ["ok", "model-decision"],
      ["schema", "invalid-schema"],
      ["evidence", "evidence-mismatch"],
      ["quota", "provider-error"],
      ["stall", "timeout"],
    ]) {
      mode = scenario;
      const result = await createSemanticChecker({
        off: false,
        timeoutMs: 500,
        provider,
        reserve: async () => true,
        prepare: async (source) => ({ code: source }),
      })(
        {
          statement: "Echo",
          source: "int main(){}",
          constraints: [{ constraintId: "S", text: "Use recursion." }],
          identities: [],
        },
        { decisions: [], semantic: ["S"] },
        new AbortController().signal,
      );
      assert.equal(result.decisions[0].reason, expected);
      assert.equal(
        result.decisions[0].verdict,
        scenario === "ok" ? "pass" : "unsure",
      );
      assert.equal(result.calls.length, 1);
      if (["ok", "schema", "evidence"].includes(scenario))
        assert.equal(result.calls[0].metadata.requestId, "synthetic-id");
      assert(!JSON.stringify(result).includes("private synthetic error"));
    }
    assert.equal(seen.length, 5);
    for (const request of seen) {
      assert.equal(request.path, "/v1/chat/completions");
      assert.equal(request.headers.authorization, "Bearer synthetic-key");
      assert.equal(request.body.model, "synthetic-owner/gemini-test");
      assert.equal(request.body.response_format.type, "json_schema");
      assert.equal(
        JSON.parse(request.body.messages[1].content).constraint.constraintId,
        "S",
      );
    }
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
