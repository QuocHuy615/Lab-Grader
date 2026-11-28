import { validCatalogId } from "../catalog/catalog.validation.js";
import { emailAddress } from "./class-student.validation.js";
import { AdminClassValidationError } from "./admin-class.types.js";

export function adminClassQuery(
  rawUrl: string,
  method: string,
  classId?: string,
  detail = false,
) {
  if (classId !== undefined && !validCatalogId(classId, "class"))
    throw new AdminClassValidationError("Invalid class identifier.");
  const query = new URL(rawUrl, "http://localhost").searchParams;
  if (rawUrl.includes("?") && !query.size)
    throw new AdminClassValidationError("Empty query is not allowed.");
  for (const key of query.keys())
    if (
      detail ||
      method !== "GET" ||
      key !== "after" ||
      query.getAll(key).length !== 1
    )
      throw new AdminClassValidationError("Invalid query parameter.");
  const after = query.get("after");
  if (
    after !== null &&
    (classId === undefined
      ? !validCatalogId(after, "class")
      : !emailAddress(after) || emailAddress(after) !== after)
  )
    throw new AdminClassValidationError("Invalid cursor.");
  return after ?? undefined;
}
export function taAssignmentInput(value: unknown) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).length !== 1 ||
    !Object.hasOwn(value, "email")
  )
    throw new AdminClassValidationError(
      "Body must contain only an existing TA's email.",
    );
  const email = emailAddress((value as Record<string, unknown>).email);
  if (!email) throw new AdminClassValidationError("Invalid TA email address.");
  return email;
}
