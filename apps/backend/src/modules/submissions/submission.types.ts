import type { JudgeResult } from "../../worker/worker.types.js";
export interface SubmissionReceipt {
  submissionId: string;
  labId: string;
  language: "cpp17";
  status: "queued" | "running" | "completed" | "failed";
  submittedAt: string;
}
export interface SubmissionView extends SubmissionReceipt {
  result?: JudgeResult;
}

export interface SubmissionInput {
  labId: string;
  actorId: string;
  language: "cpp17";
  source: string;
  receivedAt: Date;
}

export interface SubmissionStore {
  assertCanSubmit(labId: string, actorId: string): Promise<void>;
  enqueue(input: SubmissionInput): Promise<SubmissionReceipt>;
  getOwn(submissionId: string, actorId: string): Promise<SubmissionView>;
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
