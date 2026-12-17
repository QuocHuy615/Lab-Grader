import { API_ROUTE } from "@/constants";
import type {
  AppealOutcome,
  AppealReceipt,
  AppealRecord,
} from "@/features/appeals/types";
import axiosInstance from "@/services";

interface AppealHistory {
  items: AppealRecord[];
}

interface LabAppeals {
  items: (AppealRecord & { reviewId: string | null })[];
  nextCursor: string | null;
}

function submissionAppealUrl(submissionId: string): string {
  return `${API_ROUTE.SUBMISSIONS.DETAIL.API}/${encodeURIComponent(submissionId)}${API_ROUTE.APPEALS.RESOURCE}`;
}

function labAppealUrl(labId: string): string {
  return `${API_ROUTE.LABS.DETAIL.API}/${encodeURIComponent(labId)}${API_ROUTE.APPEALS.RESOURCE}`;
}

export function getAppealHistory(submissionId: string, signal: AbortSignal) {
  return axiosInstance.get<AppealHistory, AppealHistory>(
    submissionAppealUrl(submissionId) + API_ROUTE.APPEALS.HISTORY.API,
    { signal },
  );
}

export function sendAppeal(
  submissionId: string,
  constraintId: string,
  explanation: string,
) {
  return axiosInstance.post<AppealReceipt, AppealReceipt>(
    submissionAppealUrl(submissionId),
    { constraintId, explanation },
  );
}

export function getLabAppeals(
  labId: string,
  after: string | undefined,
  signal: AbortSignal,
) {
  return axiosInstance.get<LabAppeals, LabAppeals>(labAppealUrl(labId), {
    signal,
    params: { after },
  });
}

export function decideAppeal(
  labId: string,
  appealId: string,
  decision: AppealOutcome,
  reason: string,
) {
  return axiosInstance.post<AppealRecord, AppealRecord>(
    `${labAppealUrl(labId)}/${encodeURIComponent(appealId)}${API_ROUTE.APPEALS.DECISION}`,
    { decision, reason },
  );
}
