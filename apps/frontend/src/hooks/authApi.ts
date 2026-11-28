import { useMutation, type UseMutationOptions } from "@tanstack/react-query";
import { API_ROUTE } from "@/constants";
import type { Session } from "@/features/auth/types";
import { login, logout, type LoginParams } from "@/services/apis";

export function useMutationLogin(
  options?: Omit<UseMutationOptions<Session, Error, LoginParams>, "mutationFn">,
) {
  return useMutation({
    mutationKey: [API_ROUTE.AUTH.LOGIN.API_KEY],
    mutationFn: login,
    ...options,
  });
}

export function useMutationLogout(
  options?: Omit<
    UseMutationOptions<void, Error, string | undefined>,
    "mutationFn"
  >,
) {
  return useMutation({
    mutationKey: [API_ROUTE.AUTH.LOGOUT.API_KEY],
    mutationFn: (token?: string) => logout(token),
    ...options,
  });
}
