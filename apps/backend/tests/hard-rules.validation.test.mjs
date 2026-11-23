import assert from "node:assert/strict";
import { test } from "node:test";
import { validateConstraintCheck } from "../src/checker/hard-rules.validation.ts";
const source = "// first\nstd::sort(a,a+n);";
const constraints = [
  { constraintId: "C1", text: "Do not call `std::sort`." },
  { constraintId: "C2", text: "Use recursion." },
];
const checked = {
  constraints,
  report: {
    decisions: [
      {
        constraintId: "C1",
        verdict: "violation",
        reason: "banned-symbol",
        evidence: [{ line: 2, text: "std::sort(a,a+n);" }],
      },
    ],
    semantic: ["C2"],
  },
};
test("validated report reconstructs only safe fields with exact evidence", () => {
  const result = validateConstraintCheck(checked, source, constraints);
  assert.deepEqual(result, checked);
  assert.notEqual(result, checked);
});
for (const [name, edit] of [
  ["extra amount", (v) => (v.report.decisions[0].deduction = 10)],
  [
    "wrong evidence",
    (v) => (v.report.decisions[0].evidence[0].text = "invented"),
  ],
  ["no evidence", (v) => (v.report.decisions[0].evidence = [])],
  [
    "line outside source",
    (v) => (v.report.decisions[0].evidence[0].line = 999),
  ],
  ["wrong ID", (v) => (v.report.decisions[0].constraintId = "C9")],
  ["duplicate semantic", (v) => v.report.semantic.push("C2")],
  ["semantic to rule", (v) => (v.report.semantic = ["C1"])],
  ["changed snapshot", (v) => (v.constraints[0].text = "Changed")],
  ["wrong reason", (v) => (v.report.decisions[0].reason = "timeout")],
  [
    "pass with evidence",
    (v) => {
      v.report.decisions[0].verdict = "pass";
      v.report.decisions[0].reason = "no-banned-symbol";
    },
  ],
])
  test(`reject report: ${name}`, () => {
    const v = structuredClone(checked);
    edit(v);
    assert.throws(
      () => validateConstraintCheck(v, source, constraints),
      /Invalid constraint report/,
    );
  });
