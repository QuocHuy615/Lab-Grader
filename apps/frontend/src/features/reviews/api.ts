import { apiRequest } from "../../lib/api-client";
import type { ReviewQueue } from "./types";

export function fetchReviewQueue(
  labId: string,
  token: string,
  signal?: AbortSignal,
) {
  return apiRequest<ReviewQueue>(
    `/labs/${encodeURIComponent(labId)}/review-queue`,
    token,
    signal,
  );
}
