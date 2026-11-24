export interface AdminClassSummary {
  classId: string;
  name: string;
  taCount: number;
}
export interface AssignedTa {
  userId: string;
  email: string;
  assignedAt: string;
}
export interface TaAssignment {
  classId: string;
  ta: AssignedTa;
  added: boolean;
}
