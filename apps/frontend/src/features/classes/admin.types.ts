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

export interface TaAssignment {
  classId: string;
  ta: AssignedTa;
  added: boolean;
}

export interface CreateAdminClassPayload {
  classId: string;
  name: string;
}
