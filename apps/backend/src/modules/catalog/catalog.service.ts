import type {
  CatalogActor,
  CatalogStore,
  ClassSummary,
  LabSummary,
  LabDetail,
  LabFilters,
} from "./catalog.types.js";

function classroom(c: ClassSummary): ClassSummary {
  return {
    classId: c.classId,
    name: c.name,
    studentCount: c.studentCount,
    taCount: c.taCount,
    labCount: c.labCount,
  };
}

function summary(l: LabSummary): LabSummary {
  return {
    labId: l.labId,
    classId: l.classId,
    className: l.className,
    title: l.title,
    opensAt: l.opensAt,
    deadline: l.deadline,
    ...(l.maxScore !== undefined ? { maxScore: l.maxScore } : {}),
    ...(l.createdBy !== undefined ? { createdBy: l.createdBy } : {}),
    ...(l.creatorCode !== undefined ? { creatorCode: l.creatorCode } : {}),
    ...(l.creatorName !== undefined ? { creatorName: l.creatorName } : {}),
    ...(l.publishedAt !== undefined ? { publishedAt: l.publishedAt } : {}),
    availability: l.availability,
    createdByMe: l.createdByMe,
  };
}

function detail(l: LabDetail): LabDetail {
  return {
    ...summary(l),
    statement: l.statement,
    testCount: l.testCount,
    limits: {
      cpuTimeSeconds: l.limits.cpuTimeSeconds,
      memoryLimitMb: l.limits.memoryLimitMb,
    },
    constraints: l.constraints.map((c) => ({
      constraintId: c.constraintId,
      text: c.text,
      deduction: c.deduction,
    })),
  };
}

export function createCatalogService(store: CatalogStore) {
  return {
    async listClasses(actor: CatalogActor, after?: string) {
      const page = await store.listClasses(actor, after);
      return { items: page.items.map(classroom), nextCursor: page.nextCursor };
    },
    async getClass(actor: CatalogActor, id: string) {
      return classroom(await store.getClass(actor, id));
    },
    async listLabs(actor: CatalogActor, filters: LabFilters) {
      const page = await store.listLabs(actor, filters);
      return { items: page.items.map(summary), nextCursor: page.nextCursor };
    },
    async getLab(actor: CatalogActor, id: string) {
      return detail(await store.getLab(actor, id));
    },
  };
}
