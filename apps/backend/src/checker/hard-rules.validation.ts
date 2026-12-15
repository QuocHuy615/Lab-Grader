import type { ConstraintCheck } from "../worker/worker.types.js";
import { validateSemanticSnapshot } from "./semantic.persistence.js";
import {
  isBanConstraint,
  type ConstraintText,
  type HardRuleDecision,
} from "./hard-rules.js";

function invalid(): never {
  throw new Error("Invalid constraint report.");
}

function object(v: unknown, keys: string[]): v is Record<string, unknown> {
  return (
    v !== null &&
    typeof v === "object" &&
    !Array.isArray(v) &&
    Object.keys(v).length === keys.length &&
    keys.every((k) => Object.hasOwn(v, k))
  );
}

export function validateConstraintCheck(
  value: unknown,
  source: string,
  constraints: readonly ConstraintText[],
): ConstraintCheck {
  if (
    !object(
      value,
      value && typeof value === "object" && Object.hasOwn(value, "semantic")
        ? ["constraints", "report", "semantic"]
        : ["constraints", "report"],
    ) ||
    !Array.isArray(value.constraints) ||
    value.constraints.length !== constraints.length ||
    !object(value.report, ["decisions", "semantic"]) ||
    !Array.isArray(value.report.decisions) ||
    !Array.isArray(value.report.semantic)
  )
    invalid();
  const snapshot = value.constraints.map((v: unknown, i: number) => {
    const expected = constraints[i]!;
    if (
      !object(v, ["constraintId", "text"]) ||
      v.constraintId !== expected.constraintId ||
      v.text !== expected.text
    )
      invalid();
    return { ...expected };
  });
  const bans = snapshot.filter((c) => isBanConstraint(c.text));
  const semantic = snapshot
    .filter((c) => !isBanConstraint(c.text))
    .map((c) => c.constraintId);
  if (
    JSON.stringify(value.report.semantic) !== JSON.stringify(semantic) ||
    value.report.decisions.length !== bans.length
  )
    invalid();
  const lines = source.split(/\r\n|\n|\r/);
  const decisions = value.report.decisions.map(
    (d: unknown, i: number): HardRuleDecision => {
      if (
        !object(d, ["constraintId", "verdict", "reason", "evidence"]) ||
        d.constraintId !== bans[i]!.constraintId ||
        !Array.isArray(d.evidence) ||
        d.evidence.length > lines.length
      )
        invalid();
      if (d.verdict === "violation") {
        if (d.reason !== "banned-symbol" || !d.evidence.length) invalid();
      } else if (d.verdict === "pass") {
        if (d.reason !== "no-banned-symbol" || d.evidence.length) invalid();
      } else if (d.verdict === "unsure") {
        if (
          ![
            "analysis-unavailable",
            "unsupported-ban",
            "unresolved-call",
          ].includes(String(d.reason)) ||
          d.evidence.length
        )
          invalid();
      } else invalid();
      let previous = 0;
      const evidence = d.evidence.map((e: unknown) => {
        if (
          !object(e, ["line", "text"]) ||
          typeof e.line !== "number" ||
          !Number.isInteger(e.line) ||
          e.line <= previous ||
          e.line > lines.length ||
          e.text !== lines[e.line - 1]
        )
          invalid();
        previous = e.line;
        return { line: e.line, text: lines[e.line - 1]! };
      });
      return {
        constraintId: bans[i]!.constraintId,
        verdict: d.verdict,
        reason: d.reason as HardRuleDecision["reason"],
        evidence,
      };
    },
  );
  const checked: ConstraintCheck = {
    constraints: snapshot,
    report: { decisions, semantic },
  };
  if (Object.hasOwn(value, "semantic"))
    checked.semantic = validateSemanticSnapshot(
      value.semantic,
      source,
      snapshot,
    );
  return checked;
}
