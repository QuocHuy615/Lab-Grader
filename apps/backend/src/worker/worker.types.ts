import type { ConstraintText, HardRuleReport } from "../checker/hard-rules.js";
import type { SemanticSnapshot } from "../checker/semantic.persistence.js";

export interface ConstraintCheck {
  constraints: ConstraintText[];
  report: HardRuleReport;
  semantic?: SemanticSnapshot;
}

export type TestVerdict = "AC" | "WA" | "TLE" | "MLE" | "RE";
export interface JudgeResult {
  verdict: TestVerdict | "CE";
  tests: { position: number; verdict: TestVerdict }[];
}

export interface JudgePayload {
  submissionId: string;
  language: "cpp17";
  source: string;
  limits: { cpuTimeSeconds: number; memoryLimitMb: number };
  tests: { position: number; input: string; expectedOutput: string }[];
}

export interface JobClaim {
  jobId: string;
  token: string;
  attempt: number;
  traceparent?: string;
  queuedAt?: Date;
  payload: JudgePayload;
}

export type FailureReason =
  "judge-error" | "invalid-result" | "job-timeout" | "lease-expired";

export interface WorkerQueue {
  claim(leaseMs: number): Promise<JobClaim | undefined>;
  renew(claim: JobClaim, leaseMs: number): Promise<boolean>;
  complete(
    claim: JobClaim,
    result: unknown,
    checked?: ConstraintCheck,
  ): Promise<boolean>;
  fail(claim: JobClaim, reason: FailureReason): Promise<boolean>;
}

export type Judge = (
  payload: JudgePayload,
  signal: AbortSignal,
) => Promise<unknown>;
