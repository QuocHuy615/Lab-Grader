import type { ReviewQueue, ReviewQueueQuery } from "./review.types.js";

export interface ReviewEvidence {
  line: number;
  text: string;
}

export interface ReviewDecisionInput {
  verdict: "pass" | "violation";
  evidence: ReviewEvidence[];
  reason: string;
  expectedVersion: number;
  expectedRevision: string;
}

export interface ReviewProposal {
  reviewId: string;
  submissionId: string;
  submittedAt: string;
  constraintId: string;
  constraintText: string;
  deduction: number;
  verdict: "pass" | "violation" | "unsure";
  evidence: ReviewEvidence[];
  reason: string;
  explanation: string;
  origin: "hard" | "model" | "system";
  sampledPass: boolean;
}

export interface ReviewDecision {
  verdict: "pass" | "violation";
  evidence: ReviewEvidence[];
  reason: string;
  actorId: string;
  decidedAt: string;
}

export interface ReviewDetail extends ReviewProposal {
  source: string;
  revision: string;
  version: number;
  status: "pending" | "completed";
  decision: ReviewDecision | null;
  history: {
    version: number;
    previousVerdict: "pass" | "violation" | "unsure";
    decision: ReviewDecision;
  }[];
}

export interface PublishLabResult {
  labId: string;
  publishedAt: string;
  gradedCount: number;
  alreadyPublished: boolean;
}

export interface TaReviewStore {
  listAll(
    labId: string,
    actorId: string,
    query: ReviewQueueQuery,
  ): Promise<{
    labId: string;
    items: (ReviewProposal & {
      status: "pending" | "completed";
      decisionVerdict?: "pass" | "violation" | null;
    })[];
    pagination: ReviewQueue["pagination"];
  }>;
  assertAccess(labId: string, actorId: string): Promise<void>;
  list(
    labId: string,
    actorId: string,
    query: ReviewQueueQuery,
  ): Promise<ReviewQueue>;
  detail(
    labId: string,
    reviewId: string,
    actorId: string,
  ): Promise<ReviewDetail>;
  decide(
    labId: string,
    reviewId: string,
    actorId: string,
    input: ReviewDecisionInput,
  ): Promise<ReviewDetail>;
  publish?(labId: string, actorId: string): Promise<PublishLabResult>;
}

export class ReviewError extends Error {
  constructor(
    public readonly code:
      "not-found" | "forbidden" | "conflict" | "invalid-request",
    customMessage?: string,
  ) {
    super(
      customMessage ??
        (code === "forbidden"
          ? "Only an assigned TA may access this queue."
          : code === "not-found"
            ? "Lab or counted review not found."
            : code === "conflict"
              ? "The review changed. Reload before deciding."
              : "Invalid review decision or evidence."),
    );
  }
}
