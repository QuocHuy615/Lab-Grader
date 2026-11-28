import type { Lab } from "../labs/lab.types.js";
import type { Review } from "./review.types.js";

// Preserve PA2's injected in-memory adapter. It is not a database-backed queue.
export function createReviewRepository(
  labs: readonly Lab[],
  reviews: readonly Review[],
) {
  return {
    findLab: (labId: string) => labs.find((lab) => lab.labId === labId),
    listUnfinished: (labId: string) =>
      reviews
        .filter(
          (review): review is Review & { status: "pending" | "in_review" } =>
            review.labId === labId && review.status !== "completed",
        )
        .sort((left, right) => {
          const byTime =
            Date.parse(left.submittedAt) - Date.parse(right.submittedAt);
          return (
            byTime ||
            (left.reviewId < right.reviewId
              ? -1
              : left.reviewId > right.reviewId
                ? 1
                : 0)
          );
        }),
  };
}

export type ReviewRepository = ReturnType<typeof createReviewRepository>;
