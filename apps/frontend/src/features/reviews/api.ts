import { apiRequest, requestJson } from "../../lib/api-client";
import type { ReviewList, ReviewDetail, ReviewDecisionInput } from "./types";

export function fetchReviewQueue(
  labId: string,
  token: string,
  signal?: AbortSignal,
  page = 1,
  all = false,
) {
  return apiRequest<ReviewList>(
    `/labs/${encodeURIComponent(labId)}/${all ? "reviews" : "review-queue"}?page=${page}&pageSize=20`,
    token,
    signal,
  );
}
export function fetchReview(
  labId: string,
  reviewId: string,
  token: string,
  signal?: AbortSignal,
) {
  return apiRequest<ReviewDetail>(
    `/labs/${encodeURIComponent(labId)}/reviews/${encodeURIComponent(reviewId)}`,
    token,
    signal,
  );
}
export function saveReview(
  labId: string,
  reviewId: string,
  input: ReviewDecisionInput,
  token: string,
) {
  return requestJson<ReviewDetail>(
    `/labs/${encodeURIComponent(labId)}/reviews/${encodeURIComponent(reviewId)}/decisions`,
    { method: "POST", token, body: input },
  );
}
