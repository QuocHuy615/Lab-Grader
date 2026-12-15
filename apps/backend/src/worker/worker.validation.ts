import type { JudgeResult, TestVerdict } from "./worker.types.js";

export class InvalidJudgeResult extends Error {
  constructor() {
    super("Invalid judge result.");
  }
}

function object(
  value: unknown,
  keys: string[],
): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}
const verdicts: readonly unknown[] = ["AC", "WA", "TLE", "MLE", "RE"];
export function validateJudgeResult(
  value: unknown,
  positions: readonly number[],
): JudgeResult {
  if (!object(value, ["verdict", "tests"]) || !Array.isArray(value.tests))
    throw new InvalidJudgeResult();
  if (value.verdict === "CE" && value.tests.length === 0)
    return { verdict: "CE", tests: [] };
  if (
    !verdicts.includes(value.verdict) ||
    positions.length < 1 ||
    positions.length > 100 ||
    value.tests.length !== positions.length
  )
    throw new InvalidJudgeResult();
  const tests = value.tests.map((entry: unknown, i: number) => {
    if (
      !object(entry, ["position", "verdict"]) ||
      !Number.isInteger(entry.position) ||
      entry.position !== i + 1 ||
      entry.position !== positions[i] ||
      !verdicts.includes(entry.verdict)
    )
      throw new InvalidJudgeResult();
    return {
      position: entry.position as number,
      verdict: entry.verdict as TestVerdict,
    };
  });
  const overall = tests.find((test) => test.verdict !== "AC")?.verdict ?? "AC";
  if (value.verdict !== overall) throw new InvalidJudgeResult();
  return { verdict: overall, tests };
}
