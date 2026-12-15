import type { ReviewQueueQuery } from "./review.types.js";

function positiveInteger(value: string | null, fallback: number) {
  if (value === null) return fallback;
  if (!/^[1-9][0-9]*$/.test(value)) return undefined;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : undefined;
}

export function validateReviewQueueQuery(
  labId: string,
  originalUrl: string,
): { ok: true; query: ReviewQueueQuery } | { ok: false; detail: string } {
  if (!/^lab-[a-z0-9][a-z0-9-]{0,59}$/.test(labId))
    return {
      ok: false,
      detail: "labId must match lab-[a-z0-9][a-z0-9-]{0,59}.",
    };
  const params = new URL(originalUrl, "http://localhost").searchParams;
  if (
    [...params.keys()].some(
      (key) =>
        !["page", "pageSize"].includes(key) || params.getAll(key).length !== 1,
    )
  )
    return {
      ok: false,
      detail: "Only one page and one pageSize parameter are allowed.",
    };
  const page = positiveInteger(params.get("page"), 1);
  const pageSize = positiveInteger(params.get("pageSize"), 20);
  if (
    page === undefined ||
    pageSize === undefined ||
    pageSize > 100 ||
    !Number.isSafeInteger(page * pageSize)
  )
    return {
      ok: false,
      detail:
        "page and pageSize must be positive safe integers; " +
        "pageSize is at most 100 and page * pageSize must be safe.",
    };
  return { ok: true, query: { page, pageSize } };
}
