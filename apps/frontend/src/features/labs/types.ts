export interface CreateLabBody {
  title: string;
  statement: string;
  opensAt: string;
  deadline: string;
  maxScore?: number;
  constraints: { text: string; deduction: number }[];
  tests: { input: string; expectedOutput: string }[];
  limits: { cpuTimeSeconds: number; memoryLimitMb: number };
}

export interface CreatedLab extends Omit<CreateLabBody, "tests"> {
  labId: string;
  classId: string;
  createdAt: string;
  maxScore: number;
  testCount: number;
  constraints: { constraintId: string; text: string; deduction: number }[];
}
