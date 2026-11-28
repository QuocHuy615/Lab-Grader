import { validateJudgeResult } from "../../worker/worker.validation.js";
import type {
  SubmissionHistoryItem,
  SubmissionHistoryPage,
  SubmissionView,
} from "./submission.types.js";

const VERDICTS = new Set(["AC", "WA", "TLE", "MLE", "RE", "CE"]);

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
  if (value.publishedGrade) {
    view.publishedGrade = value.publishedGrade;
  }
  return view;
}

export function publicSubmissionHistoryItem(
  value: SubmissionHistoryItem,
): SubmissionHistoryItem {
  const item: SubmissionHistoryItem = {
    submissionId: value.submissionId,
    labId: value.labId,
    labTitle: value.labTitle,
    classId: value.classId,
    className: value.className,
    labDeadline: value.labDeadline,
    labAvailability: value.labAvailability === "open" ? "open" : "closed",
    language: value.language,
    status: value.status,
    submittedAt: value.submittedAt,
    isCounted: Boolean(value.isCounted),
    countedState:
      value.isCounted &&
      (value.countedState === "provisional" || value.countedState === "final")
        ? value.countedState
        : null,
  };
  if (value.status === "completed") {
    if (!value.verdict || !VERDICTS.has(value.verdict))
      throw new Error("Completed submission is missing a valid verdict.");
    item.verdict = value.verdict;
  }
  if (value.publishedGrade) {
    item.publishedGrade = value.publishedGrade;
  }
  return item;
}

export function publicSubmissionHistoryPage(
  page: SubmissionHistoryPage,
): SubmissionHistoryPage {
  return {
    items: page.items.map(publicSubmissionHistoryItem),
    nextCursor: page.nextCursor ?? null,
  };
}
