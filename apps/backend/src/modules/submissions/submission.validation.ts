export class SubmissionValidationError extends Error {}

export function validateSubmissionPath(
  id: string,
  url: string,
  kind: "lab" | "sub",
) {
  const pattern =
    kind === "lab" ? /^lab-[a-z0-9][a-z0-9-]{0,59}$/ : /^sub-[a-f0-9]{32}$/;
  if (!pattern.test(id) || url.includes("?"))
    throw new SubmissionValidationError("Invalid identifier or query string.");
}

export function validateSubmissionHistoryQuery(rawUrl: string): {
  labId?: string;
  after?: string;
} {
  const query = new URL(rawUrl, "http://localhost").searchParams;
  if (rawUrl.includes("?") && !query.size)
    throw new SubmissionValidationError("Empty query string.");
  const allowed = ["labId", "after"];
  for (const key of query.keys()) {
    if (!allowed.includes(key) || query.getAll(key).length !== 1)
      throw new SubmissionValidationError("Invalid query parameter.");
  }
  const filters: { labId?: string; after?: string } = {};
  const labId = query.get("labId");
  if (labId !== null) {
    if (!/^lab-[a-z0-9][a-z0-9-]{0,59}$/.test(labId))
      throw new SubmissionValidationError("Invalid labId filter.");
    filters.labId = labId;
  }
  const after = query.get("after");
  if (after !== null) {
    if (!/^sub-[a-f0-9]{32}$/.test(after))
      throw new SubmissionValidationError("Invalid cursor.");
    filters.after = after;
  }
  return filters;
}

export function validateSubmissionBody(body: unknown): {
  language: "cpp17";
  source: string;
} {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new SubmissionValidationError("Expected a submission object.");
  const value = body as Record<string, unknown>;
  if (
    Object.keys(value).length !== 2 ||
    value.language !== "cpp17" ||
    typeof value.source !== "string" ||
    !value.source.trim() ||
    /[\uD800-\uDFFF]/u.test(value.source) ||
    value.source.includes("\0") ||
    Buffer.byteLength(value.source, "utf8") > 65_536
  )
    throw new SubmissionValidationError(
      "Use cpp17 and nonempty UTF-8 source of at most 65536 bytes, without NUL.",
    );
  return { language: "cpp17", source: value.source };
}
