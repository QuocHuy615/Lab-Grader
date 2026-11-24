export interface SubmissionReceipt {
  submissionId: string;
  labId: string;
  language: "cpp17";
  status: "queued" | "running" | "completed" | "failed";
  submittedAt: string;
  result?: {
    verdict: "AC" | "WA" | "TLE" | "MLE" | "RE" | "CE";
    tests: { position: number; verdict: "AC" | "WA" | "TLE" | "MLE" | "RE" }[];
  };
}
