export type UserRole = "admin" | "ta" | "student";
export type UserLockStatusFilter = "active" | "locked";

export interface AdminUserItem {
  userId: string;
  email: string;
  role: UserRole;
  isLocked: boolean;
  lockedAt: string | null;
  createdAt: string;
  classCount: number;
}

export interface AdminUserListParams {
  search?: string;
  role?: UserRole;
  status?: UserLockStatusFilter;
  page?: number;
  pageSize?: number;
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
