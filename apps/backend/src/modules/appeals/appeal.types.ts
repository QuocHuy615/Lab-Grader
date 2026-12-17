export interface CreateAppealBody {
  constraintId: string;
  explanation: string;
}

export interface CreateAppealInput extends CreateAppealBody {
  submissionId: string;
  actorId: string;
  receivedAt: Date;
}

export interface AppealReceipt extends CreateAppealBody {
  appealId: string;
  submissionId: string;
  status: "pending";
  createdAt: string;
}

export type AppealFailureKind = "not-found" | "forbidden" | "conflict";

export type CreateAppealResult =
  { kind: "created"; appeal: AppealReceipt } | { kind: AppealFailureKind };

export type AppealDecision = "accepted" | "rejected";

export interface AppealDecisionBody {
  decision: AppealDecision;
  reason: string;
}

export interface AppealView extends Omit<AppealReceipt, "status"> {
  status: "pending" | AppealDecision;
  decision: {
    reason: string;
    decidedBy: string;
    decidedAt: string;
    previousScore: number;
    finalScore: number;
  } | null;
}

export interface DecideAppealInput extends AppealDecisionBody {
  labId: string;
  appealId: string;
  actorId: string;
  decidedAt: Date;
}

export type DecideAppealResult =
  { kind: "decided"; appeal: AppealView } | { kind: AppealFailureKind };

type AppealListFailure = { kind: "forbidden" | "not-found" };

export type AppealListResult =
  { kind: "listed"; items: AppealView[] } | AppealListFailure;

export type AppealLabListResult =
  | {
      kind: "listed";
      items: (AppealView & { reviewId: string | null })[];
      nextCursor: string | null;
    }
  | AppealListFailure;

export interface AppealStore {
  create(input: CreateAppealInput): Promise<CreateAppealResult>;
  listForLab(input: {
    labId: string;
    actorId: string;
    after?: string;
  }): Promise<AppealLabListResult>;
  listForStudent(input: {
    submissionId: string;
    actorId: string;
  }): Promise<AppealListResult>;
  decide(input: DecideAppealInput): Promise<DecideAppealResult>;
}
