import { validateJudgeResult } from "../../worker/worker.validation.js";
import type { SubmissionView } from "./submission.types.js";

// Deliberately enumerate fields rather than spreading a persistence record.
export function publicSubmission(value: SubmissionView): SubmissionView {
  const view: SubmissionView = {
    submissionId: value.submissionId,
    labId: value.labId,
    language: value.language,
    status: value.status,
    submittedAt: value.submittedAt,
  };
  if (value.status === "completed") {
    const result = value.result;
    view.result = validateJudgeResult(
      result,
      Array.isArray(result?.tests) ? result.tests.map((_test, i) => i + 1) : [],
    );
  }
  return view;
}
