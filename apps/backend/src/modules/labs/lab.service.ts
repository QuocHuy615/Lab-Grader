import type { Principal } from "../auth/auth.types.js";
import { LabCreationError } from "./lab.repository.js";
import type { CreateLabBody, LabStore } from "./lab.types.js";

export function createLabService(store: LabStore | undefined) {
  function requireStore() {
    if (!store) throw new Error("Lab persistence is not configured.");
    return store;
  }
  function actorId(principal: Principal) {
    if (principal.role !== "ta" || !principal.userId)
      throw new LabCreationError("forbidden");
    return principal.userId;
  }
  return {
    assertCanCreate: (classId: string, principal: Principal) =>
      requireStore().assertCanCreate(classId, actorId(principal)),
    create: (
      classId: string,
      principal: Principal,
      body: CreateLabBody,
      validatedAt: Date,
    ) =>
      requireStore().create(
        { ...body, classId, actorId: actorId(principal) },
        () => validatedAt,
      ),
  };
}

export type LabService = ReturnType<typeof createLabService>;
