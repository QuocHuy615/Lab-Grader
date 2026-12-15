export interface ClassStudent {
  userId: string;
  email: string;
  userCode?: string | null;
  fullName?: string | null;
  joinedAt: string;
}

export interface EnrollmentResult {
  classId: string;
  student: ClassStudent;
  added: boolean;
}
