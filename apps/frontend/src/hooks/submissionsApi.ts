import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import { API_ROUTE } from "@/constants";
import type {
  SubmissionHistoryPageData,
  SubmissionReceipt,
} from "@/features/submissions/types";
import { getSubmission, listSubmissions, submitCode } from "@/services/apis";

export function useQuerySubmission(
  submissionId: string | null,
  token: string,
  options?: { enabled?: boolean; pollWhenPending?: boolean },
) {
  const enabled =
    (options?.enabled ?? true) && Boolean(submissionId) && Boolean(token);
  const pollWhenPending = options?.pollWhenPending ?? true;
  return useQuery<SubmissionReceipt, Error>({
    queryKey: [API_ROUTE.SUBMISSIONS.DETAIL.API_KEY, submissionId, token],
    queryFn: ({ signal }) => getSubmission(submissionId!, signal),
    enabled,
    staleTime: 0,
    refetchInterval: (query) => {
      if (!pollWhenPending || query.state.status === "error") return false;
      const status = query.state.data?.status;
      return status === "queued" || status === "running" ? 2000 : false;
    },
  });
}

export function useQuerySubmissionHistory(
  filters: { labId?: string; after?: string },
  token: string,
  enabled = true,
) {
  return useQuery<SubmissionHistoryPageData, Error>({
    queryKey: [
      API_ROUTE.SUBMISSIONS.LIST.API_KEY,
      filters.labId ?? "",
      filters.after ?? "",
      token,
    ],
    queryFn: ({ signal }) => listSubmissions(filters, signal),
    enabled: enabled && Boolean(token),
    staleTime: 0,
  });
}

export function useMutationSubmitCode(
  options?: Omit<
    UseMutationOptions<
      SubmissionReceipt,
      Error,
      { labId: string; source: string }
    >,
    "mutationFn"
  >,
) {
  const qc = useQueryClient();
  return useMutation<
    SubmissionReceipt,
    Error,
    { labId: string; source: string }
  >({
    mutationKey: [API_ROUTE.SUBMISSIONS.CREATE.API_KEY],
    mutationFn: ({ labId, source }) => submitCode(labId, source),
    ...options,
    onSuccess: async (...args) => {
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.SUBMISSIONS.LIST.API_KEY],
      });
      await options?.onSuccess?.(...args);
    },
  });
}
