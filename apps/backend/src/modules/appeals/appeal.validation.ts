import { SubmissionValidationError } from "../submissions/submission.validation.js";
import type { CreateAppealBody } from "./appeal.types.js";

export function validateAppealBody(body: unknown): CreateAppealBody {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    throw new SubmissionValidationError("Expected an appeal object.");
  }

  const fields = body as Record<string, unknown>;
  const { constraintId, explanation } = fields;
  if (
    Object.keys(fields).length !== 2 ||
    !Object.hasOwn(fields, "constraintId") ||
    !Object.hasOwn(fields, "explanation") ||
    typeof constraintId !== "string" ||
    !/^C[1-9][0-9]*$/.test(constraintId) ||
    typeof explanation !== "string"
  ) {
    throw new SubmissionValidationError(
      "Provide only constraintId and explanation with valid values.",
    );
  }

  const trimmedExplanation = explanation.trim();
  if (
    trimmedExplanation.length === 0 ||
    Array.from(trimmedExplanation).length > 1000 ||
    trimmedExplanation.includes("\0") ||
    /[\uD800-\uDFFF]/u.test(trimmedExplanation)
  ) {
    throw new SubmissionValidationError(
      "Explanation must contain 1 to 1000 Unicode characters without NUL or unpaired surrogates.",
    );
  }

  return { constraintId, explanation: trimmedExplanation };
}
