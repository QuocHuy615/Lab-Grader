import { requestJson } from "../../lib/api-client";
import type { EnrollmentResult } from "./types";

export function addClassStudent(
  classId: string,
  email: string,
  token: string,
  signal: AbortSignal,
) {
  return requestJson<EnrollmentResult>(
    `/classes/${encodeURIComponent(classId)}/students`,
    { method: "POST", token, body: { email }, signal },
  );
}
