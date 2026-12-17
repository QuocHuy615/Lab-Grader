export interface AdminClassSummary {
  classId: string;
  name: string;
  taCount: number;
}

export interface AssignedTa {
  userId: string;
  email: string;
  userCode?: string | null;
  fullName?: string | null;
  assignedAt: string;
}

export interface AdminPage<T> {
  items: T[];
  nextCursor: string | null;
}

export interface TaAssignment {
  classId: string;
  ta: AssignedTa;
  added: boolean;
}

export interface CreateAdminClassInput {
  classId: string;
  name: string;
}

export interface AdminClassStore {
  getClass(actorId: string, classId: string): Promise<AdminClassSummary>;
  assertCanManage(actorId: string, classId?: string): Promise<void>;
  listClasses(
    actorId: string,
    after?: string,
  ): Promise<AdminPage<AdminClassSummary>>;
  createClass(
    actorId: string,
    input: CreateAdminClassInput,
  ): Promise<AdminClassSummary>;
  listTas(
    actorId: string,
    classId: string,
    after?: string,
  ): Promise<AdminPage<AssignedTa>>;
  assignTa(
    actorId: string,
    classId: string,
    email: string,
  ): Promise<TaAssignment>;
}
const messages = {
  forbidden: "Only a current administrator may manage classes and TAs.",
  "not-found": "Class or TA account not found.",
  conflict: "A class with this ID already exists.",
  "service-unavailable": "Class administration persistence is unavailable.",
};
export class AdminClassError extends Error {
  constructor(public readonly code: keyof typeof messages) {
    super(messages[code]);
  }
}

export class AdminClassValidationError extends Error {}
