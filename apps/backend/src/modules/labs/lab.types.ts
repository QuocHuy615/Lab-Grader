export interface Lab {
  labId: string;
  classId: string;
}

// Only call with validated API input. actorId comes from server authentication,
// never from a request body. Limits already include API defaults.
export interface CreateLabInput {
  actorId: string;
  classId: string;
  title: string;
  statement: string;
  opensAt: string;
  deadline: string;
  maxScore?: number;
  constraints: readonly { text: string; deduction: number }[];
  tests: readonly { input: string; expectedOutput: string }[];
  limits: { cpuTimeSeconds: number; memoryLimitMb: number };
}

export interface CreatedLab {
  labId: string;
  classId: string;
  title: string;
  statement: string;
  opensAt: string;
  deadline: string;
  maxScore: number;
  constraints: { constraintId: string; text: string; deduction: number }[];
  testCount: number;
  limits: { cpuTimeSeconds: number; memoryLimitMb: number };
  createdAt: string;
}

export type CreateLabBody = Omit<CreateLabInput, "actorId" | "classId">;

export interface LabStore {
  // Pre-body access check. create() must recheck authorization in its transaction.
  assertCanCreate(classId: string, actorId: string): Promise<void>;
  create(input: CreateLabInput, clock: () => Date): Promise<CreatedLab>;
}
