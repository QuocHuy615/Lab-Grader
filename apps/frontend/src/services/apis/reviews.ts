import { API_ROUTE } from "@/constants";
import type {
  PublishLabResult,
  ReviewDecisionInput,
  ReviewDetail,
  ReviewList,
} from "@/features/reviews/types";
import axiosInstance from "@/services";

export function fetchReviewQueue(
  labId: string,
  page = 1,
  all = false,
  signal?: AbortSignal,
): Promise<ReviewList> {
  const endpoint = all
    ? API_ROUTE.REVIEWS.LIST.API
    : API_ROUTE.REVIEWS.QUEUE.API;
  return axiosInstance.get<ReviewList, ReviewList>(
    `${API_ROUTE.LABS.DETAIL.API}/${encodeURIComponent(labId)}${endpoint}`,
    {
      params: { page, pageSize: 20 },
      signal,
    },
  );
}

export function fetchReview(
  labId: string,
  reviewId: string,
  signal?: AbortSignal,
): Promise<ReviewDetail> {
  return axiosInstance.get<ReviewDetail, ReviewDetail>(
    `${API_ROUTE.LABS.DETAIL.API}/${encodeURIComponent(labId)}${API_ROUTE.REVIEWS.LIST.API}/${encodeURIComponent(reviewId)}`,
    { signal },
  );
}

export function saveReview(
  labId: string,
  reviewId: string,
  input: ReviewDecisionInput,
): Promise<ReviewDetail> {
  return axiosInstance.post<ReviewDetail, ReviewDetail>(
    `${API_ROUTE.LABS.DETAIL.API}/${encodeURIComponent(labId)}${API_ROUTE.REVIEWS.LIST.API}/${encodeURIComponent(reviewId)}${API_ROUTE.REVIEWS.DECISION.API}`,
    input,
  );
}

export function publishLabGrades(labId: string): Promise<PublishLabResult> {
  return axiosInstance.post<PublishLabResult, PublishLabResult>(
    `${API_ROUTE.LABS.DETAIL.API}/${encodeURIComponent(labId)}${API_ROUTE.REVIEWS.PUBLISH.API}`,
  );
}
