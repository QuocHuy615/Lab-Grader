export type UserRole = "admin" | "ta" | "student";
export type UserLockStatusFilter = "active" | "locked";

export interface AdminUserItem {
  userId: string;
  email: string;
  userCode: string | null;
  fullName: string | null;
  role: UserRole;
  isLocked: boolean;
  lockedAt: string | null;
  createdAt: string;
  classCount: number;
}

export interface AdminUserListQuery {
  search?: string;
  role?: UserRole;
  status?: UserLockStatusFilter;
  page: number;
  pageSize: number;
}

export interface AdminUserPage {
  items: AdminUserItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    nextPage: number | null;
  };
}

export interface CreateAdminUserInput {
  email: string;
  password: string;
  role: UserRole;
  fullName?: string | null;
  userCode?: string | null;
}

export class AdminUserError extends Error {
  constructor(
    public readonly code:
      | "forbidden"
      | "not-found"
      | "invalid-request"
      | "conflict"
      | "service-unavailable",
    message?: string,
  ) {
    super(
      message ??
        (code === "forbidden"
          ? "Only an active administrator may manage user accounts."
          : code === "not-found"
            ? "User account was not found."
            : code === "conflict"
              ? "A user account with this email or user code already exists."
              : code === "service-unavailable"
                ? "User management storage is not configured."
                : "Invalid user management request."),
    );
    this.name = "AdminUserError";
  }
}

export class AdminUserValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminUserValidationError";
  }
}

export interface AdminUserStore {
  listUsers(actorId: string, query: AdminUserListQuery): Promise<AdminUserPage>;
  createUser(
    actorId: string,
    input: CreateAdminUserInput,
  ): Promise<AdminUserItem>;
  setUserLocked(
    actorId: string,
    targetUserId: string,
    locked: boolean,
  ): Promise<AdminUserItem>;
}
