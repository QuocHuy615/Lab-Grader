export interface CatalogActor {
  userId: string;
  role: "ta" | "student";
  now: Date;
}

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

export interface LabFilters {
  classId?: string;
  mine?: boolean;
  after?: string;
}

export interface CatalogStore {
  listClasses(
    actor: CatalogActor,
    after?: string,
  ): Promise<CatalogPage<ClassSummary>>;
  getClass(actor: CatalogActor, classId: string): Promise<ClassSummary>;
  listLabs(
    actor: CatalogActor,
    filters: LabFilters,
  ): Promise<CatalogPage<LabSummary>>;
  getLab(actor: CatalogActor, labId: string): Promise<LabDetail>;
}

export class CatalogError extends Error {
  constructor(public readonly code: "forbidden" | "not-found") {
    super(
      code === "forbidden"
        ? "Current role does not allow catalog access."
        : "Class or lab not found.",
    );
  }
}
