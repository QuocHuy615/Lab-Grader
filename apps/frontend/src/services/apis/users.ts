import { API_ROUTE } from "@/constants";
import type {
  AdminUserItem,
  AdminUserListParams,
  AdminUserPage,
  CreateAdminUserPayload,
} from "@/features/users/types";
import axiosInstance from "@/services";

export function getAdminUsers(
  params: AdminUserListParams,
  signal?: AbortSignal,
): Promise<AdminUserPage> {
  const query: Record<string, string | number> = {};
  if (params.search?.trim()) query.search = params.search.trim();
  if (params.role) query.role = params.role;
  if (params.status) query.status = params.status;
  if (params.page) query.page = params.page;
  if (params.pageSize) query.pageSize = params.pageSize;

  return axiosInstance.get<AdminUserPage, AdminUserPage>(
    API_ROUTE.ADMIN.USERS.API,
    {
      params: query,
      signal,
    },
  );
}

export function createAdminUser(
  payload: CreateAdminUserPayload,
): Promise<AdminUserItem> {
  return axiosInstance.post<AdminUserItem, AdminUserItem>(
    API_ROUTE.ADMIN.USERS.API,
    payload,
  );
}

export function setAdminUserLock(
  userId: string,
  locked: boolean,
): Promise<AdminUserItem> {
  return axiosInstance.patch<AdminUserItem, AdminUserItem>(
    `${API_ROUTE.ADMIN.USERS.API}/${encodeURIComponent(userId)}${API_ROUTE.ADMIN.USER_LOCK.API}`,
    { locked },
  );
}
