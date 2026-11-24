import { requestJson } from "../../lib/api-client";
import type { SubmissionReceipt } from "./types";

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
