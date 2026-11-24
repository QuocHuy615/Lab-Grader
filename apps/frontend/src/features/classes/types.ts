export interface ClassStudent {
  userId: string;
  email: string;
  joinedAt: string;
}
export interface EnrollmentResult {
  classId: string;
  student: ClassStudent;
  added: boolean;
}
