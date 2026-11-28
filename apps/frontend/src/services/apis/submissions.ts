import { API_ROUTE } from "@/constants";
import type {
  SubmissionHistoryPageData,
  SubmissionReceipt,
} from "@/features/submissions/types";
import axiosInstance from "@/services";

export function submitCode(
  labId: string,
  source: string,
): Promise<SubmissionReceipt> {
  return axiosInstance.post<SubmissionReceipt, SubmissionReceipt>(
    `${API_ROUTE.LABS.DETAIL.API}/${encodeURIComponent(labId)}${API_ROUTE.SUBMISSIONS.CREATE.API}`,
    { language: "cpp17", source },
  );
}

export function getSubmission(
  id: string,
  signal?: AbortSignal,
): Promise<SubmissionReceipt> {
  return axiosInstance.get<SubmissionReceipt, SubmissionReceipt>(
    `${API_ROUTE.SUBMISSIONS.DETAIL.API}/${encodeURIComponent(id)}`,
    { signal },
  );
}

export function listSubmissions(
  options: { labId?: string; after?: string },
  signal?: AbortSignal,
): Promise<SubmissionHistoryPageData> {
  const params: Record<string, string> = {};
  if (options.labId) params.labId = options.labId;
  if (options.after) params.after = options.after;
  return axiosInstance.get<
    SubmissionHistoryPageData,
    SubmissionHistoryPageData
  >(API_ROUTE.SUBMISSIONS.LIST.API, {
    params,
    signal,
  });
}
