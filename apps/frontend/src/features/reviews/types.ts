// Public HTTP types only: do not import backend/SQL modules into browser code.
export interface ReviewQueue {
  labId: string;
  items: {
    reviewId: string;
    submissionId: string;
    status: "pending" | "in_review" | "completed";
    submittedAt: string;
    constraintId?: string;
    constraintText?: string;
    deduction?: number;
    verdict?: "pass" | "violation" | "unsure";
    evidence?: Evidence[];
    reason?: string;
    explanation?: string;
    origin?: "hard" | "model" | "system";
    sampledPass?: boolean;
    decisionVerdict?: "pass" | "violation" | null;
  }[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    nextPage: number | null;
  };
}

export interface Evidence {
  line: number;
  text: string;
}

export interface Decision {
  verdict: "pass" | "violation";
  evidence: Evidence[];
  reason: string;
  actorId: string;
  decidedAt: string;
}

export interface ReviewDetail {
  reviewId: string;
  submissionId: string;
  submittedAt: string;
  constraintId: string;
  constraintText: string;
  deduction: number;
  verdict: "pass" | "violation" | "unsure";
  evidence: Evidence[];
  reason: string;
  explanation: string;
  origin: "hard" | "model" | "system";
  sampledPass: boolean;
  source: string;
  revision: string;
  version: number;
  status: "pending" | "completed";
  decision: Decision | null;
  history: { version: number; previousVerdict: string; decision: Decision }[];
}

export interface PublishLabResult {
  labId: string;
  publishedAt: string;
  gradedCount: number;
  alreadyPublished: boolean;
}

export interface ReviewDecisionInput {
  verdict: "pass" | "violation";
  evidence: Evidence[];
  reason: string;
  expectedVersion: number;
  expectedRevision: string;
}

export interface ReviewList {
  labId: string;
  items: (Omit<ReviewQueue["items"][number], "status"> & {
    status: "pending" | "in_review" | "completed";
  })[];
  pagination: ReviewQueue["pagination"];
}
