import assert from "node:assert/strict";
import { test } from "node:test";
import { validateSemanticSnapshot } from "../src/checker/semantic.persistence.ts";
const source = "int main(){}",
  constraints = [{ constraintId: "C2", text: "Use recursion." }];
const decision = {
  constraintId: "C2",
  verdict: "violation",
  evidence: [{ line: 1, text: source }],
  reason: "model-decision",
  explanation: "No recursion.",
};
const snapshot = {
  statement: "Print input",
  report: {
    decisions: [decision],
    calls: [
      {
        constraintId: "C2",
        input: {
          statement: "Print input",
          constraint: constraints[0],
          code: [{ line: 1, text: source }],
        },
        metadata: {
          requestId: "synthetic",
          model: "fake",
          inputTokens: 10,
          outputTokens: 4,
        },
        elapsedMs: 10,
        outcome: "model-decision",
      },
    ],
  },
};
test("semantic snapshot validates exact evidence and reconstructs safe fields", () =>
  assert.deepEqual(
    validateSemanticSnapshot(snapshot, source, constraints, "Print input"),
    snapshot,
  ));
for (const [name, edit] of [
  [
    "invented evidence",
    (v) => (v.report.decisions[0].evidence[0].text = "invented"),
  ],
  ["extra deduction", (v) => (v.report.decisions[0].deduction = 4)],
  ["missing call log", (v) => (v.report.calls = [])],
  ["duplicate call", (v) => v.report.calls.push(v.report.calls[0])],
  ["unknown constraint", (v) => (v.report.decisions[0].constraintId = "C9")],
  ["changed statement", (v) => (v.statement = "Changed")],
  [
    "private prompt",
    (v) => (v.report.calls[0].input.code[0].text = "23120001"),
  ],
  ["invalid usage", (v) => (v.report.calls[0].metadata.inputTokens = -1)],
  [
    "call during model off",
    (v) => {
      v.report.decisions[0] = {
        ...decision,
        verdict: "unsure",
        reason: "model-off",
        evidence: [],
        explanation: "",
      };
      v.report.calls[0].outcome = "model-off";
    },
  ],
])
  test(`reject semantic persistence: ${name}`, () => {
    const v = structuredClone(snapshot);
    edit(v);
    assert.throws(
      () =>
        validateSemanticSnapshot(v, source, constraints, "Print input", [
          "23120001",
        ]),
      /Invalid semantic report/,
    );
  });
