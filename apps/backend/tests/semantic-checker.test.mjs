import assert from "node:assert/strict";
import { test } from "node:test";
import { createSemanticChecker } from "../src/checker/semantic.service.ts";
import { estimateCkeyCallVnd } from "../src/checker/model-pricing.ts";
const context = {
  statement: "Print input.",
  source: "// private\nint main(){}",
  constraints: [
    { constraintId: "C1", text: "Do not call `std::sort`." },
    { constraintId: "C2", text: "Use recursion." },
  ],
  identities: ["23120001@student.hcmus.edu.vn", "23120001"],
};
const hard = {
  decisions: [
    {
      constraintId: "C1",
      verdict: "pass",
      reason: "no-banned-symbol",
      evidence: [],
    },
  ],
  semantic: ["C2"],
};
const answer = {
  constraintId: "C2",
  verdict: "violation",
  evidence: [{ line: 2, text: "int main(){}" }],
  reason: "No recursion.",
};
function fixture(extra = {}) {
  const calls = [];
  const checker = createSemanticChecker({
    off: false,
    timeoutMs: 100,
    prepare: async () => ({ code: "          \nint main(){}" }),
    reserve: async () => true,
    provider: async (request) => {
      calls.push(request);
      return {
        value: answer,
        metadata: {
          requestId: "synthetic",
          model: "fake",
          inputTokens: 20,
          outputTokens: 10,
        },
      };
    },
    ...extra,
  });
  return {
    calls,
    check: (c = context, signal = new AbortController().signal) =>
      checker(c, hard, signal),
  };
}
test("only semantic IDs call model, payload excludes identity/tests/deduction and hard decisions", async () => {
  const f = fixture();
  const result = await f.check();
  assert.equal(f.calls.length, 1);
  assert.deepEqual(Object.keys(f.calls[0]).sort(), [
    "code",
    "constraint",
    "statement",
  ]);
  assert.equal(f.calls[0].constraint.constraintId, "C2");
  assert.ok(!JSON.stringify(f.calls).includes("private"));
  assert.equal(result.decisions[0].verdict, "violation");
  assert.equal(result.calls.length, 1);
});
test("model off never prepares, reserves or calls provider", async () => {
  const f = fixture({
    off: true,
    prepare: async () => assert.fail(),
    reserve: async () => assert.fail(),
    provider: async () => assert.fail(),
  });
  const r = await f.check();
  assert.equal(r.decisions[0].reason, "model-off");
  assert.deepEqual(r.calls, []);
});
test("hard-only input makes no provider/preparation call", async () => {
  const checker = createSemanticChecker({
    off: false,
    timeoutMs: 100,
    prepare: async () => assert.fail(),
    reserve: async () => assert.fail(),
    provider: async () => assert.fail(),
  });
  assert.deepEqual(
    await checker(
      context,
      { decisions: [], semantic: [] },
      new AbortController().signal,
    ),
    { decisions: [], calls: [] },
  );
});
for (const value of [
  { ...answer, deduction: 3 },
  { ...answer, constraintId: "C1" },
  { ...answer, verdict: "accepted" },
  { ...answer, evidence: [] },
  "not JSON",
  { ...answer, reason: 5 },
])
  test(`invalid schema becomes unsure: ${JSON.stringify(value)}`, async () => {
    const r = await fixture({ provider: async () => ({ value }) }).check();
    assert.equal(r.decisions[0].verdict, "unsure");
    assert.equal(r.decisions[0].reason, "invalid-schema");
  });
for (const evidence of [
  [{ line: 2, text: "invented" }],
  [{ line: 1, text: "// private" }],
  [{ line: 999, text: "int main(){}" }],
])
  test("invented/comment-only/out-of-range evidence becomes unsure", async () => {
    const r = await fixture({
      provider: async () => ({ value: { ...answer, evidence } }),
    }).check();
    assert.equal(r.decisions[0].reason, "evidence-mismatch");
  });
test("verbatim code quoted at the wrong line becomes unsure", async () => {
  const code = "int auxiliary() { return 1; }";
  const source = `${code}\nint main() { return 0; }`;
  const result = await fixture({
    prepare: async () => ({ code: source }),
    provider: async () => ({
      value: { ...answer, evidence: [{ line: 2, text: code }] },
    }),
  }).check({ ...context, source });
  assert.equal(result.decisions[0].verdict, "unsure");
  assert.equal(result.decisions[0].reason, "evidence-mismatch");
  assert.deepEqual(result.decisions[0].evidence, []);
});

test("model call telemetry includes the estimated tariff charge", async () => {
  const finished = [];
  await fixture({
    estimateCallVnd: (input, output) =>
      estimateCkeyCallVnd("thanhnhan9023/gemini-3.8-flash-high", input, output),
    telemetry: {
      start(event) {
        assert.equal(event, "model.call");
        return {
          run: (operation) => operation(),
          finish: (details) => finished.push(details),
        };
      },
    },
  }).check();
  assert.equal(finished.length, 1);
  assert.equal(finished[0].estimatedCostVnd, 26);
});

test("model unsure retains a distinct reason", async () => {
  const r = await fixture({
    provider: async () => ({
      value: { ...answer, verdict: "unsure", evidence: [] },
    }),
  }).check();
  assert.equal(r.decisions[0].reason, "model-unsure");
});
test("timeout wins over an adapter ignoring AbortSignal", async () => {
  let signal;
  const r = await fixture({
    timeoutMs: 15,
    provider: async (_r, s) => {
      signal = s;
      return new Promise(() => {});
    },
  }).check();
  assert.equal(r.decisions[0].reason, "timeout");
  assert.equal(signal.aborted, true);
});
test("shutdown cancellation rejects instead of completing unsure", async () => {
  const stop = new AbortController();
  const f = fixture({
    provider: async () => {
      stop.abort();
      return new Promise(() => {});
    },
  });
  await assert.rejects(f.check(context, stop.signal), { name: "AbortError" });
});
test("privacy failure and exhausted allowance prevent provider call", async () => {
  const f = fixture({
    prepare: async () => ({ code: "23120001\nint main(){}" }),
  });
  assert.equal((await f.check()).decisions[0].reason, "privacy-blocked");
  assert.equal(f.calls.length, 0);
  const limited = fixture({ reserve: async () => false });
  assert.equal((await limited.check()).decisions[0].reason, "call-limit");
  assert.equal(limited.calls.length, 0);
});
test("provider exceptions are reduced to safe fixed reasons", async () => {
  const r = await fixture({
    provider: async () => {
      throw Error("PRIVATE API KEY");
    },
  }).check();
  assert.equal(r.decisions[0].reason, "provider-error");
  assert.ok(!JSON.stringify(r).includes("PRIVATE"));
});
