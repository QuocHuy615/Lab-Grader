import { SubmissionValidationError } from "../submissions/submission.validation.js";
import type { CreateAppealBody } from "./appeal.types.js";

export function validateAppealBody(body: unknown): CreateAppealBody {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    throw new SubmissionValidationError("Expected an appeal object.");
  }

  const fieldNames = Object.keys(body);
  if (
    fieldNames.length !== 2 ||
    !fieldNames.includes("constraintId") ||
    !fieldNames.includes("explanation")
  ) {
    throw new SubmissionValidationError(
      "Provide exactly constraintId and explanation.",
    );
  }

  const { constraintId, explanation } = body as Record<string, unknown>;
  if (
    typeof constraintId !== "string" ||
    !/^C[1-9][0-9]*$/.test(constraintId)
  ) {
    throw new SubmissionValidationError("Use a constraint ID like C1 or C2.");
  }

  if (typeof explanation !== "string") {
    throw new SubmissionValidationError("Explanation must be text.");
  }

  const trimmedExplanation = explanation.trim();
  // Count Unicode code points so that a single emoji counts as one.
  const characterCount = Array.from(trimmedExplanation).length;
  if (characterCount < 1 || characterCount > 1000) {
    throw new SubmissionValidationError(
      "Explanation must contain 1 to 1000 Unicode characters.",
    );
  }

  const containsNul = trimmedExplanation.includes("\0");
  const hasUnpairedSurrogate = /[\uD800-\uDFFF]/u.test(trimmedExplanation);
  if (containsNul || hasUnpairedSurrogate) {
    throw new SubmissionValidationError(
      "Explanation must contain valid Unicode text without NUL characters.",
    );
  }

  return { constraintId, explanation: trimmedExplanation };
}
