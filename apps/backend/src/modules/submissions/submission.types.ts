import type { JudgeResult } from "../../worker/worker.types.js";

export interface SubmissionReceipt {
  submissionId: string;
  labId: string;
  language: "cpp17";
  status: "queued" | "running" | "completed" | "failed";
  submittedAt: string;
}

export interface PublishedGradeViolation {
  constraintId: string;
  constraintText: string;
  deduction: number;
  reason: string;
  evidence?: { line: number; text: string }[];
}

export interface PublishedGradeView {
  maxScore: number;
  baseScore: number;
  totalDeduction: number;
  finalScore: number;
  publishedAt: string;
  violations: PublishedGradeViolation[];
}

export interface SubmissionView extends SubmissionReceipt {
  result?: JudgeResult;
  publishedGrade?: PublishedGradeView;
}

export interface SubmissionHistoryItem {
  submissionId: string;
  labId: string;
  labTitle: string;
  classId: string;
  className: string;
  labDeadline: string;
  labAvailability: "open" | "closed";
  language: "cpp17";
  status: "queued" | "running" | "completed" | "failed";
  submittedAt: string;
  verdict?: JudgeResult["verdict"];
  isCounted: boolean;
  countedState: "provisional" | "final" | null;
  publishedGrade?: PublishedGradeView;
}

export interface SubmissionHistoryPage {
  items: SubmissionHistoryItem[];
  nextCursor: string | null;
}

export interface SubmissionHistoryQuery {
  actorId: string;
  now: Date;
  labId?: string;
  after?: string;
}

export interface SubmissionInput {
  labId: string;
  actorId: string;
  language: "cpp17";
  source: string;
  receivedAt: Date;
  traceparent?: string;
}

export interface SubmissionStore {
  assertCanSubmit(labId: string, actorId: string): Promise<void>;
  enqueue(input: SubmissionInput): Promise<SubmissionReceipt>;
  getOwn(submissionId: string, actorId: string): Promise<SubmissionView>;
  listOwn(query: SubmissionHistoryQuery): Promise<SubmissionHistoryPage>;
}

export class SubmissionError extends Error {
  constructor(public readonly code: "not-found" | "forbidden" | "conflict") {
    super(
      code === "not-found"
        ? "Resource not found."
        : code === "forbidden"
          ? "Only a student in this class may access this submission endpoint."
          : "This lab is not accepting submissions at the received time.",
    );
  }
}
