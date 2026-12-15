import { ClassStudentValidationError } from "./class-student.types.js";

export function emailAddress(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  const email = value.trim().toLowerCase();
  if (
    email.length > 254 ||
    [...email].some((character) => {
      const code = character.codePointAt(0)!;
      return code < 32 || code === 127 || (code >= 0xd800 && code <= 0xdfff);
    }) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  )
    return;
  return email;
}

export function classStudentPath(
  classId: string,
  rawUrl: string,
  method: string,
): string | undefined {
  if (!/^class-[a-z0-9][a-z0-9-]{0,59}$/.test(classId))
    throw new ClassStudentValidationError("Invalid class identifier.");
  const query = new URL(rawUrl, "http://localhost").searchParams;
  if (rawUrl.includes("?") && !query.size)
    throw new ClassStudentValidationError("Empty query is not allowed.");
  for (const key of query.keys())
    if (method !== "GET" || key !== "after" || query.getAll(key).length !== 1)
      throw new ClassStudentValidationError("Invalid query parameter.");
  const after = query.get("after");
  if (after !== null && (!emailAddress(after) || emailAddress(after) !== after))
    throw new ClassStudentValidationError("Invalid email cursor.");
  return after ?? undefined;
}

export function enrollmentInput(value: unknown): string {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).length !== 1 ||
    !Object.hasOwn(value, "email")
  )
    throw new ClassStudentValidationError(
      "Body must contain only an existing student's email.",
    );
  const email = emailAddress((value as Record<string, unknown>).email);
  if (!email)
    throw new ClassStudentValidationError(
      "Email must be a valid address of at most 254 characters.",
    );
  return email;
}
