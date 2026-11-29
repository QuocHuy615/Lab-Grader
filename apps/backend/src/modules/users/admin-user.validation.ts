import { emailAddress } from "../classes/class-student.validation.js";
import {
  AdminUserValidationError,
  type AdminUserListQuery,
  type CreateAdminUserInput,
  type UserLockStatusFilter,
  type UserRole,
} from "./admin-user.types.js";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_ROLES = new Set<UserRole>(["admin", "ta", "student"]);
const VALID_STATUSES = new Set<UserLockStatusFilter>(["active", "locked"]);
const ALLOWED_QUERY_KEYS = new Set([
  "search",
  "role",
  "status",
  "page",
  "pageSize",
]);

export function parseAdminUsersQuery(originalUrl: string): AdminUserListQuery {
  const url = new URL(originalUrl, "http://localhost");
  const seen = new Set<string>();
  for (const key of url.searchParams.keys()) {
    if (!ALLOWED_QUERY_KEYS.has(key)) {
      throw new AdminUserValidationError(`Unknown query parameter: ${key}`);
    }
    if (seen.has(key)) {
      throw new AdminUserValidationError(`Duplicate query parameter: ${key}`);
    }
    seen.add(key);
  }

  const rawSearch = url.searchParams.get("search")?.trim();
  if (rawSearch !== undefined && rawSearch.length > 254) {
    throw new AdminUserValidationError("Search query is too long.");
  }

  const rawRole = url.searchParams.get("role");
  if (rawRole !== null && !VALID_ROLES.has(rawRole as UserRole)) {
    throw new AdminUserValidationError("Invalid role filter.");
  }

  const rawStatus = url.searchParams.get("status");
  if (
    rawStatus !== null &&
    !VALID_STATUSES.has(rawStatus as UserLockStatusFilter)
  ) {
    throw new AdminUserValidationError("Invalid status filter.");
  }

  const rawPage = url.searchParams.get("page");
  let page = 1;
  if (rawPage !== null) {
    if (!/^[1-9][0-9]*$/.test(rawPage)) {
      throw new AdminUserValidationError("page must be a positive integer.");
    }
    page = Number(rawPage);
  }

  const rawPageSize = url.searchParams.get("pageSize");
  let pageSize = 10;
  if (rawPageSize !== null) {
    if (!/^[1-9][0-9]*$/.test(rawPageSize)) {
      throw new AdminUserValidationError(
        "pageSize must be a positive integer.",
      );
    }
    pageSize = Number(rawPageSize);
    if (pageSize > 100) {
      throw new AdminUserValidationError("pageSize cannot exceed 100.");
    }
  }

  return {
    ...(rawSearch ? { search: rawSearch } : {}),
    ...(rawRole ? { role: rawRole as UserRole } : {}),
    ...(rawStatus ? { status: rawStatus as UserLockStatusFilter } : {}),
    page,
    pageSize,
  };
}

export function validateUserIdParam(userId: string): string {
  if (!UUID_PATTERN.test(userId)) {
    throw new AdminUserValidationError("Invalid userId format.");
  }
  return userId.toLowerCase();
}

export function validateLockBody(body: unknown): boolean {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AdminUserValidationError("Request body must be a JSON object.");
  }
  const obj = body as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length !== 1 || !Object.hasOwn(obj, "locked")) {
    throw new AdminUserValidationError("Provide only { locked: boolean }.");
  }
  if (typeof obj.locked !== "boolean") {
    throw new AdminUserValidationError("locked must be a boolean.");
  }
  return obj.locked;
}

const ALLOWED_CREATE_KEYS = new Set([
  "email",
  "password",
  "role",
  "fullName",
  "userCode",
]);

export function validateCreateUserBody(body: unknown): CreateAdminUserInput {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AdminUserValidationError("Request body must be a JSON object.");
  }
  const obj = body as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (!ALLOWED_CREATE_KEYS.has(key)) {
      throw new AdminUserValidationError(`Unknown field: ${key}`);
    }
  }

  const email = emailAddress(obj.email);
  if (!email || email.length < 3) {
    throw new AdminUserValidationError("Valid email address is required.");
  }

  if (typeof obj.password !== "string") {
    throw new AdminUserValidationError("Password is required.");
  }
  const password = obj.password;
  if (password.length < 6 || password.length > 128 || !password.trim()) {
    throw new AdminUserValidationError(
      "Password must be between 6 and 128 characters.",
    );
  }

  if (typeof obj.role !== "string" || !VALID_ROLES.has(obj.role as UserRole)) {
    throw new AdminUserValidationError(
      "Role must be one of admin, ta, or student.",
    );
  }

  let fullName: string | null = null;
  if (obj.fullName !== undefined && obj.fullName !== null) {
    if (typeof obj.fullName !== "string") {
      throw new AdminUserValidationError("fullName must be a string.");
    }
    const trimmed = obj.fullName.trim();
    if (trimmed.length > 120) {
      throw new AdminUserValidationError(
        "fullName must not exceed 120 characters.",
      );
    }
    fullName = trimmed.length > 0 ? trimmed : null;
  }

  let userCode: string | null = null;
  if (obj.userCode !== undefined && obj.userCode !== null) {
    if (typeof obj.userCode !== "string") {
      throw new AdminUserValidationError("userCode must be a string.");
    }
    const trimmed = obj.userCode.trim();
    if (trimmed.length > 32) {
      throw new AdminUserValidationError(
        "userCode must not exceed 32 characters.",
      );
    }
    userCode = trimmed.length > 0 ? trimmed : null;
  }

  return {
    email,
    password,
    role: obj.role as UserRole,
    fullName,
    userCode,
  };
}
