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
  verdict?: "AC" | "WA" | "TLE" | "MLE" | "RE" | "CE";
  isCounted: boolean;
  countedState: "provisional" | "final" | null;
}

export interface SubmissionHistoryPageData {
  items: SubmissionHistoryItem[];
  nextCursor: string | null;
}
