import type { Principal } from "../auth/auth.types.js";
import type { ReviewRepository } from "./review.repository.js";
import type { ReviewQueue, ReviewQueueQuery } from "./review.types.js";

export function getReviewQueue(
  repository: ReviewRepository,
  principal: Principal,
  labId: string,
  { page, pageSize }: ReviewQueueQuery,
):
  | { ok: true; data: ReviewQueue }
  | { ok: false; reason: "not-found" | "forbidden" } {
  const lab = repository.findLab(labId);
  if (!lab) return { ok: false, reason: "not-found" };
  if (principal.role !== "ta" || !principal.classIds.includes(lab.classId))
    return { ok: false, reason: "forbidden" };
  const queue = repository.listUnfinished(labId);
  const offset = (page - 1) * pageSize;
  const items = queue
    .slice(offset, offset + pageSize)
    .map(({ reviewId, submissionId, status, submittedAt }) => ({
      reviewId,
      submissionId,
      status,
      submittedAt,
    }));
  return {
    ok: true,
    data: {
      labId,
      items,
      pagination: {
        page,
        pageSize,
        total: queue.length,
        nextPage: offset + items.length < queue.length ? page + 1 : null,
      },
    },
  };
}
