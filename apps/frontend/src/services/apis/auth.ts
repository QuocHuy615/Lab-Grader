import { API_ROUTE } from "@/constants";
import type { Session, SessionUser } from "@/features/auth/types";
import type { RefreshTokenResponse } from "@/interfaces/auth.interfaces";
import axiosInstance from "@/services";

export interface LoginParams {
  email: string;
  password: string;
}

export function login(params: LoginParams): Promise<Session> {
  return axiosInstance.post<Session, Session>(API_ROUTE.AUTH.LOGIN.API, params);
}

export function refreshToken(token: string): Promise<RefreshTokenResponse> {
  return axiosInstance.post<RefreshTokenResponse, RefreshTokenResponse>(
    API_ROUTE.AUTH.REFRESH.API,
    { refreshToken: token },
  );
}

export function logout(token?: string): Promise<void> {
  return axiosInstance.post<void, void>(
    API_ROUTE.AUTH.LOGOUT.API,
    undefined,
    token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
  );
}

export function getCurrentUser(
  token?: string,
  signal?: AbortSignal,
): Promise<SessionUser> {
  return axiosInstance.get<SessionUser, SessionUser>(API_ROUTE.AUTH.ME.API, {
    signal,
    ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
  });
}
