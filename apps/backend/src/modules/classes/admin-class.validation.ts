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

const ALLOWED_CREATE_CLASS_KEYS = new Set(["classId", "name"]);

export function createClassInput(value: unknown): {
  classId: string;
  name: string;
} {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AdminClassValidationError("Request body must be a JSON object.");
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (!ALLOWED_CREATE_CLASS_KEYS.has(key)) {
      throw new AdminClassValidationError(`Unknown field: ${key}`);
    }
  }
  if (typeof obj.classId !== "string") {
    throw new AdminClassValidationError("classId is required.");
  }
  const classId = obj.classId.trim().toLowerCase();
  if (!validCatalogId(classId, "class")) {
    throw new AdminClassValidationError(
      "classId must match ^class-[a-z0-9][a-z0-9-]{0,59}$.",
    );
  }
  if (typeof obj.name !== "string") {
    throw new AdminClassValidationError("name is required.");
  }
  const name = obj.name.trim();
  if (name.length < 1 || name.length > 200) {
    throw new AdminClassValidationError(
      "Class name must be between 1 and 200 characters.",
    );
  }
  return { classId, name };
}
