export type AppealOutcome = "accepted" | "rejected";

export interface AppealRecord {
  appealId: string;
  submissionId: string;
  constraintId: string;
  explanation: string;
  status: "pending" | AppealOutcome;
  createdAt: string;
  decision: {
    reason: string;
    decidedBy: string;
    decidedAt: string;
    previousScore: number;
    finalScore: number;
  } | null;
}

export type AppealReceipt = Omit<AppealRecord, "decision"> & {
  status: "pending";
};
