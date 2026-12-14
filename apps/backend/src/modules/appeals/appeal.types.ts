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

export interface AppealStore {
  create(input: CreateAppealInput): Promise<CreateAppealResult>;
}
