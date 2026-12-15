import type { ConstraintText } from "./hard-rules.js";

export interface SemanticContext {
  statement: string;
  source: string;
  constraints: ConstraintText[];
  identities: string[];
}

export interface ModelRequest {
  statement: string;
  constraint: ConstraintText;
  code: { line: number; text: string }[];
}

export interface ModelMetadata {
  requestId: string | null;
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
}

export type SemanticReason =
  | "model-decision"
  | "model-unsure"
  | "model-off"
  | "invalid-schema"
  | "evidence-mismatch"
  | "timeout"
  | "provider-error"
  | "privacy-blocked"
  | "preparation-failed"
  | "call-limit";

export interface SemanticDecision {
  constraintId: string;
  verdict: "pass" | "violation" | "unsure";
  evidence: { line: number; text: string }[];
  reason: SemanticReason;
  explanation: string;
}

export interface ModelCallLog {
  constraintId: string;
  input: ModelRequest;
  metadata: ModelMetadata;
  elapsedMs: number;
  outcome: SemanticReason;
}

export interface SemanticReport {
  decisions: SemanticDecision[];
  calls: ModelCallLog[];
}

export type ModelProvider = (
  request: ModelRequest,
  signal: AbortSignal,
  stage?: "verification",
) => Promise<{
  value: unknown;
  metadata?: Partial<ModelMetadata>;
}>;

export function exactObject(
  value: unknown,
  keys: string[],
): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((k) => Object.hasOwn(value, k))
  );
}
