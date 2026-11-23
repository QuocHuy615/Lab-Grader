export interface SubmissionReceipt {
  submissionId: string;
  labId: string;
  language: "cpp17";
  status: "queued" | "running" | "completed" | "failed";
  submittedAt: string;
}
