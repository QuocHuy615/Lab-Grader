import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import { API_ROUTE } from "@/constants";
import type {
  PublishLabResult,
  ReviewDecisionInput,
  ReviewDetail,
  ReviewList,
} from "@/features/reviews/types";
import {
  fetchReview,
  fetchReviewQueue,
  publishLabGrades,
  saveReview,
} from "@/services/apis";

export function useQueryReviewQueue(
  labId: string,
  page: number,
  all: boolean,
  token: string,
  enabled = true,
) {
  return useQuery<ReviewList, Error>({
    queryKey: [
      all ? API_ROUTE.REVIEWS.LIST.API_KEY : API_ROUTE.REVIEWS.QUEUE.API_KEY,
      labId,
      page,
      all,
      token,
    ],
    queryFn: ({ signal }) => fetchReviewQueue(labId, page, all, signal),
    enabled: enabled && Boolean(labId) && Boolean(token),
    staleTime: 0,
  });
}

export function useQueryReviewDetail(
  labId: string,
  reviewId: string,
  token: string,
  enabled = true,
) {
  return useQuery<ReviewDetail, Error>({
    queryKey: [API_ROUTE.REVIEWS.DETAIL.API_KEY, labId, reviewId, token],
    queryFn: ({ signal }) => fetchReview(labId, reviewId, signal),
    enabled: enabled && Boolean(labId) && Boolean(reviewId) && Boolean(token),
    staleTime: 0,
  });
}

export function useMutationSaveReview(
  options?: Omit<
    UseMutationOptions<
      ReviewDetail,
      Error,
      { labId: string; reviewId: string; input: ReviewDecisionInput }
    >,
    "mutationFn"
  >,
) {
  const qc = useQueryClient();
  return useMutation<
    ReviewDetail,
    Error,
    { labId: string; reviewId: string; input: ReviewDecisionInput }
  >({
    mutationKey: [API_ROUTE.REVIEWS.DECISION.API_KEY],
    mutationFn: ({ labId, reviewId, input }) =>
      saveReview(labId, reviewId, input),
    ...options,
    onSuccess: async (data, variables, context, mutation) => {
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.REVIEWS.QUEUE.API_KEY, variables.labId],
      });
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.REVIEWS.LIST.API_KEY, variables.labId],
      });
      await qc.invalidateQueries({
        queryKey: [
          API_ROUTE.REVIEWS.DETAIL.API_KEY,
          variables.labId,
          variables.reviewId,
        ],
      });
      await options?.onSuccess?.(data, variables, context, mutation);
    },
  });
}

export function useMutationPublishLab(
  options?: Omit<
    UseMutationOptions<PublishLabResult, Error, string>,
    "mutationFn"
  >,
) {
  const qc = useQueryClient();
  return useMutation<PublishLabResult, Error, string>({
    mutationKey: [API_ROUTE.REVIEWS.PUBLISH.API_KEY],
    mutationFn: (labId: string) => publishLabGrades(labId),
    ...options,
    onSuccess: async (data, labId, context, mutation) => {
      await qc.invalidateQueries({ queryKey: [API_ROUTE.LABS.LIST.API_KEY] });
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.LABS.DETAIL.API_KEY, labId],
      });
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.REVIEWS.QUEUE.API_KEY, labId],
      });
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.REVIEWS.LIST.API_KEY, labId],
      });
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.SUBMISSIONS.LIST.API_KEY],
      });
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.SUBMISSIONS.DETAIL.API_KEY],
      });
      await options?.onSuccess?.(data, labId, context, mutation);
    },
  });
}
