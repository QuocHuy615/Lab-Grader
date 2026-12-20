import type { Principal } from "../auth/auth.types.js";
import {
  publicSubmission,
  publicSubmissionHistoryPage,
} from "./submission.public.js";
import {
  SubmissionError,
  type SubmissionStore,
  type SubmissionInput,
} from "./submission.types.js";

export class SubmissionUnavailableError extends Error {}

export function createSubmissionService(store: SubmissionStore | undefined) {
  function persistence() {
    if (!store)
      throw new SubmissionUnavailableError(
        "Submission storage is unavailable.",
      );
    return store;
  }
  function actor(principal: Principal) {
    if (principal.role !== "student" || !principal.userId)
      throw new SubmissionError("forbidden");
    return principal.userId;
  }
  return {
    authorize: (labId: string, principal: Principal) =>
      persistence().assertCanSubmit(labId, actor(principal)),
    enqueue: (
      labId: string,
      principal: Principal,
      body: Pick<SubmissionInput, "language" | "source">,
      receivedAt: Date,
      traceparent?: string,
    ) =>
      persistence().enqueue({
        ...body,
        labId,
        actorId: actor(principal),
        receivedAt,
        ...(traceparent ? { traceparent } : {}),
      }),
    getOwn: async (id: string, principal: Principal) =>
      publicSubmission(await persistence().getOwn(id, actor(principal))),
    listOwn: async (
      principal: Principal,
      filters: { labId?: string; after?: string },
      now: Date,
    ) =>
      publicSubmissionHistoryPage(
        await persistence().listOwn({
          actorId: actor(principal),
          now,
          ...filters,
        }),
      ),
  };
}

export type SubmissionService = ReturnType<typeof createSubmissionService>;
