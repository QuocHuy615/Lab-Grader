import { ReviewError, type ReviewDecisionInput } from "./ta-review.types.js";

function object(
  value: unknown,
  keys: string[],
): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((k) => Object.hasOwn(value, k))
  );
}

export function validateReviewPath(
  labId: string,
  reviewId: string,
  url: string,
) {
  if (
    !/^lab-[a-z0-9][a-z0-9-]{0,59}$/.test(labId) ||
    !/^review-[a-f0-9]{32}$/.test(reviewId) ||
    url.includes("?")
  )
    throw new ReviewError("invalid-request");
}

export function validateReviewDecision(value: unknown): ReviewDecisionInput {
  if (
    !object(value, [
      "verdict",
      "evidence",
      "reason",
      "expectedVersion",
      "expectedRevision",
    ]) ||
    !["pass", "violation"].includes(String(value.verdict)) ||
    typeof value.reason !== "string" ||
    !value.reason.trim() ||
    Array.from(value.reason.trim()).length > 1000 ||
    typeof value.expectedVersion !== "number" ||
    !Number.isSafeInteger(value.expectedVersion) ||
    value.expectedVersion < 1 ||
    value.expectedVersion >= 2147483647 ||
    typeof value.expectedRevision !== "string" ||
    !/^[a-f0-9]{32}$/.test(value.expectedRevision) ||
    !Array.isArray(value.evidence) ||
    value.evidence.length > 20 ||
    (value.verdict === "violation" && !value.evidence.length) ||
    (value.verdict === "pass" && value.evidence.length)
  )
    throw new ReviewError("invalid-request");
  let previous = 0;
  const evidence = value.evidence.map((e: unknown) => {
    if (
      !object(e, ["line", "text"]) ||
      typeof e.line !== "number" ||
      !Number.isInteger(e.line) ||
      e.line <= previous ||
      e.line > 65537 ||
      typeof e.text !== "string" ||
      !e.text.trim() ||
      Buffer.byteLength(e.text) > 65536
    )
      throw new ReviewError("invalid-request");
    previous = e.line;
    return { line: e.line, text: e.text };
  });
  return {
    verdict: value.verdict as "pass" | "violation",
    evidence,
    reason: value.reason.trim(),
    expectedVersion: value.expectedVersion,
    expectedRevision: value.expectedRevision,
  };
}
