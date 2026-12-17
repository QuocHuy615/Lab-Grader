export interface ClassSummary {
  classId: string;
  name: string;
  studentCount: number;
  taCount: number;
  labCount: number;
}

export interface LabSummary {
  labId: string;
  classId: string;
  className: string;
  title: string;
  opensAt: string;
  deadline: string;
  maxScore?: number;
  createdBy?: string;
  creatorCode?: string | null;
  creatorName?: string | null;
  publishedAt?: string | null;
  availability: "upcoming" | "open" | "closed";
  createdByMe: boolean;
}

export interface LabDetail extends LabSummary {
  statement: string;
  constraints: { constraintId: string; text: string; deduction: number }[];
  testCount: number;
  limits: { cpuTimeSeconds: number; memoryLimitMb: number };
}

export interface CatalogPage<T> {
  items: T[];
  nextCursor: string | null;
}
