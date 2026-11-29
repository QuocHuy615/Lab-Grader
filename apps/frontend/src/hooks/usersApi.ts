import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import { API_ROUTE } from "@/constants";
import type {
  AdminUserItem,
  AdminUserListParams,
  AdminUserPage,
  CreateAdminUserPayload,
} from "@/features/users/types";
import {
  createAdminUser,
  getAdminUsers,
  setAdminUserLock,
} from "@/services/apis";

export function useQueryAdminUsers(
  params: AdminUserListParams,
  token: string,
  enabled = true,
) {
  return useQuery<AdminUserPage, Error>({
    queryKey: [
      API_ROUTE.ADMIN.USERS.API_KEY,
      params.search ?? "",
      params.role ?? "",
      params.status ?? "",
      params.page ?? 1,
      params.pageSize ?? 10,
      token,
    ],
    queryFn: ({ signal }) => getAdminUsers(params, signal),
    enabled: enabled && Boolean(token),
    staleTime: 0,
  });
}

export function useMutationCreateAdminUser(
  options?: Omit<
    UseMutationOptions<AdminUserItem, Error, CreateAdminUserPayload>,
    "mutationFn"
  >,
) {
  const qc = useQueryClient();
  return useMutation<AdminUserItem, Error, CreateAdminUserPayload>({
    mutationKey: [API_ROUTE.ADMIN.USERS.API_KEY, "create"],
    mutationFn: (payload) => createAdminUser(payload),
    ...options,
    onSuccess: async (...args) => {
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.ADMIN.USERS.API_KEY],
      });
      await options?.onSuccess?.(...args);
    },
  });
}

export function useMutationSetUserLock(
  options?: Omit<
    UseMutationOptions<
      AdminUserItem,
      Error,
      { userId: string; locked: boolean }
    >,
    "mutationFn"
  >,
) {
  const qc = useQueryClient();
  return useMutation<AdminUserItem, Error, { userId: string; locked: boolean }>(
    {
      mutationKey: [API_ROUTE.ADMIN.USER_LOCK.API_KEY],
      mutationFn: ({ userId, locked }) => setAdminUserLock(userId, locked),
      ...options,
      onSuccess: async (...args) => {
        await qc.invalidateQueries({
          queryKey: [API_ROUTE.ADMIN.USERS.API_KEY],
        });
        await options?.onSuccess?.(...args);
      },
    },
  );
}
