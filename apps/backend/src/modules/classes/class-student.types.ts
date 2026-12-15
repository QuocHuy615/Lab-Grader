export interface ClassStudent {
  userId: string;
  email: string;
  userCode?: string | null;
  fullName?: string | null;
  joinedAt: string;
}

export interface ClassStudentPage {
  items: ClassStudent[];
  nextCursor: string | null;
}

export interface EnrollmentResult {
  classId: string;
  student: ClassStudent;
  added: boolean;
}

export interface ClassStudentStore {
  assertCanManage(classId: string, actorId: string): Promise<void>;
  list(
    classId: string,
    actorId: string,
    after?: string,
  ): Promise<ClassStudentPage>;
  add(
    classId: string,
    actorId: string,
    email: string,
  ): Promise<EnrollmentResult>;
}
const messages = {
  forbidden: "Only a currently assigned TA may manage this class's students.",
  "class-not-found": "Class not found.",
  "student-not-found": "Student account not found.",
  "service-unavailable": "Class membership persistence is unavailable.",
};
export class ClassStudentError extends Error {
  constructor(public readonly code: keyof typeof messages) {
    super(messages[code]);
  }
}

export class ClassStudentValidationError extends Error {}
