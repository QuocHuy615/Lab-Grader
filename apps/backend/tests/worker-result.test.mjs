import assert from "node:assert/strict";
import { test } from "node:test";
import { validateJudgeResult } from "../src/worker/worker.validation.ts";

const pass = {
  verdict: "AC",
  tests: [
    { position: 1, verdict: "AC" },
    { position: 2, verdict: "AC" },
  ],
};
test("judge result validation accepts passing tests and returns an independent safe shape", () => {
  const result = validateJudgeResult(pass, [1, 2]);
  assert.deepEqual(result, pass);
  assert.notEqual(result, pass);
  assert.notEqual(result.tests[0], pass.tests[0]);
});
test("CE has no per-test verdicts", () => {
  assert.deepEqual(validateJudgeResult({ verdict: "CE", tests: [] }, [1, 2]), {
    verdict: "CE",
    tests: [],
  });
});
for (const verdict of ["WA", "TLE", "MLE", "RE"])
  test(`overall ${verdict} uses first failing test`, () => {
    const result = {
      verdict,
      tests: [
        { position: 1, verdict: "AC" },
        { position: 2, verdict },
      ],
    };
    assert.deepEqual(validateJudgeResult(result, [1, 2]), result);
  });
for (const [name, value] of [
  ["null", null],
  ["array", []],
  ["missing fields", {}],
  ["unknown verdict", { ...pass, verdict: "Accepted" }],
  ["inconsistent overall", { ...pass, verdict: "WA" }],
  [
    "false AC",
    {
      verdict: "AC",
      tests: [
        { position: 1, verdict: "WA" },
        { position: 2, verdict: "AC" },
      ],
    },
  ],
  ["missing test", { verdict: "AC", tests: [pass.tests[0]] }],
  [
    "duplicate positions",
    { verdict: "AC", tests: [pass.tests[0], pass.tests[0]] },
  ],
  ["out of order", { verdict: "AC", tests: [pass.tests[1], pass.tests[0]] }],
  [
    "noninteger position",
    { verdict: "AC", tests: [{ position: 1.5, verdict: "AC" }, pass.tests[1]] },
  ],
  ["CE per test", { verdict: "CE", tests: [pass.tests[0]] }],
  ["deduction", { ...pass, deduction: 10 }],
  [
    "private output",
    {
      verdict: "AC",
      tests: [{ position: 1, verdict: "AC", stdout: "private" }, pass.tests[1]],
    },
  ],
  [
    "first failure mismatch",
    {
      verdict: "RE",
      tests: [
        { position: 1, verdict: "WA" },
        { position: 2, verdict: "RE" },
      ],
    },
  ],
])
  test(`rejects malformed judge result: ${name}`, () => {
    assert.throws(
      () => validateJudgeResult(value, [1, 2]),
      /Invalid judge result/,
    );
  });
