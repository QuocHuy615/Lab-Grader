import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDataset } from "../src/checker/dataset.runner.ts";
import { checkHardRules } from "../src/checker/hard-rules.ts";
import { checkerArgs } from "../src/checker/dataset.args.ts";

const constraints = [
  { constraintId: "B", text: "Do not call `std::sort`." },
  { constraintId: "S", text: "Use recursion." },
];
const fixture = (solution = "unseen/s01") => ({
  solution,
  statement: "Print a result.",
  source: "int main(){}",
  constraints,
});
const base = () => ({
  off: true,
  timeoutMs: 20,
  labCallLimit: 1,
  signal: new AbortController().signal,
  hardCheck: async (source, constraints) =>
    checkHardRules(source, constraints, {
      references: [],
      includes: [],
      uncertainCalls: false,
    }),
  prepare: async () => {
    throw new Error("must not prepare when off");
  },
  provider: async () => {
    throw new Error("must not call network when off");
  },
});
test("model-off emits every pair and bypasses preparation/provider", async () => {
  const result = await checkDataset([fixture()], base());
  assert.deepEqual(result.predictions, [
    { solution: "unseen/s01", constraint: "B", verdict: "pass", evidence: [] },
    {
      solution: "unseen/s01",
      constraint: "S",
      verdict: "unsure",
      evidence: [],
    },
  ]);
  assert.equal(result.report.decisions[1].reason, "model-off");
  assert.deepEqual(result.calls, []);
});
test("live runner calls semantic pairs only, enforcing per-problem allowance", async () => {
  const seen = [];
  const result = await checkDataset(
    [fixture(), fixture("unseen/s02"), fixture("another/s01")],
    {
      ...base(),
      off: false,
      prepare: async (source) => ({ code: source }),
      provider: async (input) => {
        seen.push(input);
        return {
          value: {
            constraintId: "S",
            verdict: "pass",
            evidence: [],
            reason: "Verified.",
          },
        };
      },
    },
  );
  assert.equal(seen.length, 2);
  assert(seen.every((input) => input.constraint.constraintId === "S"));
  assert(seen.every((input) => !Object.hasOwn(input.constraint, "deduction")));
  assert.equal(result.report.decisions[3].reason, "call-limit");
});
const exampleViolation = {
  constraintId: "S",
  verdict: "violation",
  evidence: [{ line: 1, text: "int main(){}" }],
  reason: "No recursive calls.",
};

for (const [name, response, reason, verdict] of [
  ["agreement", exampleViolation, "model-decision", "violation"],
  [
    "disagreement",
    { ...exampleViolation, verdict: "pass", evidence: [] },
    "verification-disagreement",
    "unsure",
  ],
  [
    "inexact confirmation evidence",
    { ...exampleViolation, evidence: [{ line: 1, text: "different" }] },
    "evidence-mismatch",
    "unsure",
  ],
  ["malformed confirmation", {}, "invalid-schema", "unsure"],
])
  test(`semantic violation verification handles ${name}`, async () => {
    const requests = [];
    const result = await checkDataset([fixture()], {
      ...base(),
      off: false,
      labCallLimit: 2,
      prepare: async (source) => ({ code: source }),
      provider: async (input, _signal, stage) => {
        requests.push({ input, stage });
        return {
          value: stage === "verification" ? response : exampleViolation,
        };
      },
    });
    assert.deepEqual(
      requests.map(({ stage }) => stage),
      [undefined, "verification"],
    );
    assert.deepEqual(requests[0].input, requests[1].input);
    assert.deepEqual(
      result.calls.map(({ stage }) => stage),
      [undefined, "verification"],
    );
    assert.equal(result.report.decisions[1].reason, reason);
    assert.equal(result.predictions[1].verdict, verdict);
    assert.deepEqual(
      result.predictions[1].evidence,
      verdict === "violation" ? exampleViolation.evidence : [],
    );
  });

test("verification uses the same per-problem allowance", async () => {
  let calls = 0;
  const result = await checkDataset([fixture()], {
    ...base(),
    off: false,
    prepare: async (source) => ({ code: source }),
    provider: async () => {
      calls++;
      return { value: exampleViolation };
    },
  });
  assert.equal(calls, 1);
  assert.equal(result.calls.length, 1);
  assert.equal(result.predictions[1].verdict, "unsure");
  assert.equal(result.report.decisions[1].reason, "call-limit");
});

test("verification observes the per-call timeout", async () => {
  const result = await checkDataset([fixture()], {
    ...base(),
    off: false,
    labCallLimit: 2,
    prepare: async (source) => ({ code: source }),
    provider: async (_input, _signal, stage) =>
      stage === "verification"
        ? new Promise(() => {})
        : { value: exampleViolation },
  });
  assert.equal(result.predictions[1].verdict, "unsure");
  assert.equal(result.report.decisions[1].reason, "timeout");
  assert.equal(result.calls[1].stage, "verification");
  assert.equal(result.calls[1].outcome, "timeout");
});

test("malformed model output and timeout stay unsure in predictions", async () => {
  for (const provider of [
    async () => ({ value: {} }),
    async () => new Promise(() => {}),
  ]) {
    const result = await checkDataset([fixture()], {
      ...base(),
      off: false,
      prepare: async (source) => ({ code: source }),
      provider,
    });
    assert.equal(result.predictions[1].verdict, "unsure");
    assert.equal(result.calls.length, 1);
  }
});
test("cancellation stops the run without a completed result", async () => {
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(
    checkDataset([fixture()], { ...base(), signal: stop.signal }),
  );
});
test("pacing is global across problems and outside the model timeout", async () => {
  const starts = [];
  const progress = [];
  const result = await checkDataset([fixture(), fixture("other/s01")], {
    ...base(),
    off: false,
    timeoutMs: 10,
    requestIntervalMs: 50,
    prepare: async (source) => ({ code: source }),
    provider: async () => {
      starts.push(performance.now());
      return {
        value: {
          constraintId: "S",
          verdict: "pass",
          evidence: [],
          reason: "Verified",
        },
      };
    },
    onProgress: (p) => progress.push(p),
  });
  assert.equal(result.calls.length, 2);
  assert(starts[1] - starts[0] >= 40);
  assert(result.calls.every((c) => c.outcome === "model-decision"));
  assert.deepEqual(progress.at(-1), {
    solutions: 2,
    pairs: 4,
    calls: 2,
    responsesWithRequestId: 0,
    outcomes: { "model-decision": 2 },
  });
});
test("quota gate skips later model calls without fabricating call logs", async () => {
  let allowed = true;
  const result = await checkDataset([fixture(), fixture("other/s01")], {
    ...base(),
    off: false,
    canCall: () => allowed,
    prepare: async (source) => ({ code: source }),
    provider: async () => {
      allowed = false;
      throw new Error("Synthetic provider quota");
    },
  });
  assert.equal(result.calls.length, 1);
  assert.equal(result.report.decisions[1].reason, "provider-error");
  assert.equal(result.report.decisions[3].reason, "call-limit");
});
test("cancellation interrupts the pacing wait before a second call", async () => {
  const stop = new AbortController();
  let count = 0;
  await assert.rejects(
    checkDataset([fixture(), fixture("other/s01")], {
      ...base(),
      off: false,
      requestIntervalMs: 300,
      signal: stop.signal,
      prepare: async (source) => ({ code: source }),
      provider: async () => {
        count++;
        return {
          value: {
            constraintId: "S",
            verdict: "pass",
            evidence: [],
            reason: "Verified",
          },
        };
      },
      onProgress: () => setTimeout(() => stop.abort(), 1),
    }),
  );
  assert.equal(count, 1);
});
test("invalid pacing configuration fails before any model call", async () => {
  for (const requestIntervalMs of [-1, 60001, NaN])
    await assert.rejects(
      checkDataset([fixture()], { ...base(), requestIntervalMs }),
    );
});
test("CLI arguments reject duplicates, omissions and unknown flags", () => {
  assert.equal(checkerArgs(["--help"]), undefined);
  assert.deepEqual(
    checkerArgs(["--data", "some folder", "--predictions", "out.jsonl"]),
    {
      data: "some folder",
      predictions: "out.jsonl",
    },
  );
  for (const args of [
    [],
    ["--data"],
    ["--data", "x", "--data", "y"],
    ["--labels", "x"],
    ["--data", "x", "--predictions", "--help"],
  ])
    assert.throws(() => checkerArgs(args));
});
