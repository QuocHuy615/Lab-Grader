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
