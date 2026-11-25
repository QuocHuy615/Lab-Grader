import { requestJson } from "../../lib/api-client";
import type { SubmissionHistoryPageData, SubmissionReceipt } from "./types";

export function submitCode(labId: string, source: string, token: string) {
  return requestJson<SubmissionReceipt>(
    `/labs/${encodeURIComponent(labId)}/submissions`,
    {
      method: "POST",
      token,
      body: { language: "cpp17", source },
    },
  );
}
export function getSubmission(id: string, token: string, signal?: AbortSignal) {
  return requestJson<SubmissionReceipt>(
    `/submissions/${encodeURIComponent(id)}`,
    { token, signal },
  );
}

export function listSubmissions(
  options: { labId?: string; after?: string },
  token: string,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams();
  if (options.labId) params.set("labId", options.labId);
  if (options.after) params.set("after", options.after);
  const query = params.toString();
  return requestJson<SubmissionHistoryPageData>(
    `/submissions${query ? `?${query}` : ""}`,
    { token, signal },
  );
}
