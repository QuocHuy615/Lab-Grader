import { exactObject, type SemanticDecision } from "./semantic.types.js";

export function unsure(
  constraintId: string,
  reason: SemanticDecision["reason"],
): SemanticDecision {
  return {
    constraintId,
    verdict: "unsure",
    evidence: [],
    reason,
    explanation: "",
  };
}

export function validateModelDecision(
  value: unknown,
  constraintId: string,
  source: string,
  clean: string,
): SemanticDecision {
  if (
    !exactObject(value, ["constraintId", "verdict", "evidence", "reason"]) ||
    value.constraintId !== constraintId ||
    !["pass", "violation", "unsure"].includes(String(value.verdict)) ||
    typeof value.reason !== "string" ||
    value.reason.length > 1000 ||
    !Array.isArray(value.evidence) ||
    value.evidence.length > 20 ||
    (value.verdict === "violation" && value.evidence.length === 0)
  )
    return unsure(constraintId, "invalid-schema");
  const original = source.split(/\r\n|\n|\r/),
    sanitized = clean.split(/\r\n|\n|\r/);
  const evidence: SemanticDecision["evidence"] = [];
  let previous = 0;
  for (const e of value.evidence) {
    if (
      !exactObject(e, ["line", "text"]) ||
      typeof e.line !== "number" ||
      !Number.isInteger(e.line) ||
      typeof e.text !== "string"
    )
      return unsure(constraintId, "invalid-schema");
    if (
      e.line <= previous ||
      e.line > original.length ||
      e.text !== original[e.line - 1] ||
      e.text !== sanitized[e.line - 1] ||
      !sanitized[e.line - 1]?.trim()
    )
      return unsure(constraintId, "evidence-mismatch");
    previous = e.line;
    evidence.push({ line: e.line, text: e.text });
  }
  return {
    constraintId,
    verdict: value.verdict as SemanticDecision["verdict"],
    evidence,
    reason: value.verdict === "unsure" ? "model-unsure" : "model-decision",
    explanation: value.reason,
  };
}
