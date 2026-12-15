import type { ConstraintText } from "./hard-rules.js";
import { isBanConstraint } from "./hard-rules.js";
import { privateInput } from "./semantic.service.js";
import {
  exactObject,
  type SemanticReport,
  type SemanticDecision,
  type ModelCallLog,
} from "./semantic.types.js";

export interface SemanticSnapshot {
  statement: string;
  report: SemanticReport;
}

function invalid(): never {
  throw new Error("Invalid semantic report.");
}
const reasons = [
  "model-decision",
  "model-unsure",
  "model-off",
  "invalid-schema",
  "evidence-mismatch",
  "timeout",
  "provider-error",
  "privacy-blocked",
  "preparation-failed",
  "call-limit",
];
const noCall = [
  "model-off",
  "privacy-blocked",
  "preparation-failed",
  "call-limit",
];
export function validateSemanticSnapshot(
  value: unknown,
  source: string,
  constraints: readonly ConstraintText[],
  statement?: string,
  identities: readonly string[] = [],
): SemanticSnapshot {
  if (
    !exactObject(value, ["statement", "report"]) ||
    typeof value.statement !== "string" ||
    Array.from(value.statement).length > 65536 ||
    (statement !== undefined && value.statement !== statement) ||
    !exactObject(value.report, ["decisions", "calls"]) ||
    !Array.isArray(value.report.decisions) ||
    !Array.isArray(value.report.calls)
  )
    invalid();
  const semantic = constraints.filter((c) => !isBanConstraint(c.text));
  const statementText = value.statement;
  if (
    value.report.decisions.length !== semantic.length ||
    value.report.calls.length > semantic.length
  )
    invalid();
  const lines = source.split(/\r\n|\n|\r/);
  const decisions = value.report.decisions.map(
    (d: unknown, i: number): SemanticDecision => {
      if (
        !exactObject(d, [
          "constraintId",
          "verdict",
          "evidence",
          "reason",
          "explanation",
        ]) ||
        d.constraintId !== semantic[i]!.constraintId ||
        !["pass", "violation", "unsure"].includes(String(d.verdict)) ||
        !reasons.includes(String(d.reason)) ||
        typeof d.explanation !== "string" ||
        d.explanation.length > 1000 ||
        !Array.isArray(d.evidence) ||
        d.evidence.length > 20
      )
        invalid();
      if (d.verdict !== "unsure" && d.reason !== "model-decision") invalid();
      if (d.verdict === "unsure" && d.reason === "model-decision") invalid();
      if (d.verdict === "violation" && !d.evidence.length) invalid();
      if (
        d.reason !== "model-decision" &&
        d.reason !== "model-unsure" &&
        (d.evidence.length || d.explanation)
      )
        invalid();
      let previous = 0;
      const evidence = d.evidence.map((e: unknown) => {
        if (
          !exactObject(e, ["line", "text"]) ||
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
        constraintId: semantic[i]!.constraintId,
        verdict: d.verdict as SemanticDecision["verdict"],
        reason: d.reason as SemanticDecision["reason"],
        explanation: d.explanation,
        evidence,
      };
    },
  );
  const seen = new Set<string>();
  const calls = value.report.calls.map((c: unknown): ModelCallLog => {
    if (
      !exactObject(c, [
        "constraintId",
        "input",
        "metadata",
        "elapsedMs",
        "outcome",
      ]) ||
      typeof c.constraintId !== "string" ||
      seen.has(c.constraintId) ||
      !Number.isInteger(c.elapsedMs) ||
      Number(c.elapsedMs) < 0 ||
      Number(c.elapsedMs) > 120000 ||
      !exactObject(c.input, ["statement", "constraint", "code"]) ||
      c.input.statement !== value.statement ||
      !exactObject(c.input.constraint, ["constraintId", "text"]) ||
      !Array.isArray(c.input.code) ||
      c.input.code.length !== lines.length ||
      !exactObject(c.metadata, [
        "requestId",
        "model",
        "inputTokens",
        "outputTokens",
      ])
    )
      invalid();
    const constraint = semantic.find((s) => s.constraintId === c.constraintId);
    const decision = decisions.find((d) => d.constraintId === c.constraintId);
    if (
      !constraint ||
      !decision ||
      noCall.includes(decision.reason) ||
      c.outcome !== decision.reason ||
      c.input.constraint.constraintId !== constraint.constraintId ||
      c.input.constraint.text !== constraint.text
    )
      invalid();
    const code = c.input.code.map((line: unknown, i: number) => {
      if (
        !exactObject(line, ["line", "text"]) ||
        line.line !== i + 1 ||
        typeof line.text !== "string" ||
        /[\r\n]/.test(line.text)
      )
        invalid();
      return { line: i + 1, text: line.text };
    });
    const input = {
      statement: statementText,
      constraint: { ...constraint },
      code,
    };
    if (
      Buffer.byteLength(JSON.stringify(input)) > 262144 ||
      privateInput(JSON.stringify(input), identities)
    )
      invalid();
    for (const e of decision.evidence)
      if (e.text !== code[e.line - 1]?.text || !e.text.trim()) invalid();
    for (const key of ["requestId", "model"])
      if (
        c.metadata[key] !== null &&
        (typeof c.metadata[key] !== "string" ||
          !/^[A-Za-z0-9_.:/-]{1,200}$/.test(c.metadata[key] as string))
      )
        invalid();
    for (const key of ["inputTokens", "outputTokens"])
      if (
        c.metadata[key] !== null &&
        (!Number.isSafeInteger(c.metadata[key]) ||
          Number(c.metadata[key]) < 0 ||
          Number(c.metadata[key]) > 10000000)
      )
        invalid();
    seen.add(c.constraintId);
    return {
      constraintId: c.constraintId,
      input,
      metadata: {
        requestId: c.metadata.requestId as string | null,
        model: c.metadata.model as string | null,
        inputTokens: c.metadata.inputTokens as number | null,
        outputTokens: c.metadata.outputTokens as number | null,
      },
      elapsedMs: Number(c.elapsedMs),
      outcome: decision.reason,
    };
  });
  for (const d of decisions)
    if (!noCall.includes(d.reason) && !seen.has(d.constraintId)) invalid();
  return { statement: value.statement, report: { decisions, calls } };
}
