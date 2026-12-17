import { SubmissionValidationError } from "../submissions/submission.validation.js";
import type { AppealDecisionBody, CreateAppealBody } from "./appeal.types.js";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateAppealId(id: string): void {
  if (!uuidPattern.test(id))
    throw new SubmissionValidationError("Invalid appeal identifier.");
}

export function validateAppealCursor(url: string): string | undefined {
  if (!url.includes("?")) return undefined;
  const params = new URL(url, "http://localhost").searchParams;
  const after = params.get("after");
  if (params.size !== 1 || !after || !uuidPattern.test(after))
    throw new SubmissionValidationError("Use one valid appeal cursor.");
  return after;
}

export function validateAppealDecision(body: unknown): AppealDecisionBody {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new SubmissionValidationError("Expected an appeal decision object.");

  const { decision, reason } = body as Record<string, unknown>;
  if (
    Object.keys(body).length !== 2 ||
    (decision !== "accepted" && decision !== "rejected") ||
    typeof reason !== "string"
  )
    throw new SubmissionValidationError(
      "Provide exactly decision (accepted or rejected) and reason.",
    );

  const trimmed = reason.trim();
  if (
    !trimmed ||
    Array.from(trimmed).length > 1000 ||
    trimmed.includes("\0") ||
    /[\uD800-\uDFFF]/u.test(trimmed)
  )
    throw new SubmissionValidationError(
      "Reason must contain 1 to 1000 valid Unicode characters without NUL.",
    );

  return { decision, reason: trimmed };
}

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
