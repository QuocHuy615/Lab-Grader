import axios, { type InternalAxiosRequestConfig } from "axios";
import { API_ROUTE } from "@/constants";
import type { RefreshTokenResponse } from "@/interfaces/auth.interfaces";
import { tokenStorage } from "@/utils/tokenStorage";

const apiBase = (
  import.meta.env.VITE_API_BASE_URL ??
  import.meta.env.VITE_API_URL ??
  "/api"
).replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function defaultStatusMessage(status: number): string {
  if (status === 401) {
    return "Email, mật khẩu hoặc phiên đăng nhập không hợp lệ.";
  }
  if (status === 403) {
    return "Bạn không có quyền thực hiện thao tác này.";
  }
  if (status === 429) {
    return "Bạn đã thử đăng nhập quá nhiều lần. Vui lòng chờ một phút.";
  }
  return `Yêu cầu không thành công (${status}).`;
}

const axiosInstance = axios.create({
  baseURL: apiBase,
  timeout: 30_000,
  headers: {
    "Content-Type": "application/json",
  },
});

const refreshInstance = axios.create({
  baseURL: apiBase,
  timeout: 30_000,
  headers: {
    "Content-Type": "application/json",
  },
});

let refreshPromise: Promise<string> | null = null;

export function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const refreshToken = tokenStorage.getRefreshToken();
      if (!refreshToken) {
        throw new ApiError(401, "Refresh token not found.");
      }
      const { data } = await refreshInstance.post<RefreshTokenResponse>(
        API_ROUTE.AUTH.REFRESH.API,
        { refreshToken },
      );
      tokenStorage.setAccessToken(data.accessToken);
      if (data.refreshToken) {
        tokenStorage.setRefreshToken(data.refreshToken);
      }
      return data.accessToken;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

axiosInstance.interceptors.request.use(
  (config) => {
    if (!config.headers.Authorization) {
      const token = tokenStorage.getAccessToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error: unknown) => Promise.reject(error),
);

axiosInstance.interceptors.response.use(
  (response) => {
    if (
      response.config.responseType === "arraybuffer" ||
      response.config.responseType === "blob"
    ) {
      return response;
    }
    return response.data;
  },
  async (error: unknown) => {
    if (axios.isCancel(error)) {
      return Promise.reject(error);
    }

    if (!axios.isAxiosError(error) || !error.response) {
      return Promise.reject(
        new Error("Network error or no response from server."),
      );
    }

    const { status, data } = error.response as {
      status: number;
      data?: { message?: string; Message?: string };
    };
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const requestUrl = originalRequest?.url ?? "";

    const isAuthEndpoint =
      requestUrl.endsWith(API_ROUTE.AUTH.LOGIN.API) ||
      requestUrl.endsWith(API_ROUTE.AUTH.REFRESH.API) ||
      requestUrl.endsWith(API_ROUTE.AUTH.ME.API);

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthEndpoint &&
      tokenStorage.getRefreshToken()
    ) {
      originalRequest._retry = true;
      try {
        const nextAccessToken = await refreshAccessToken();
        originalRequest.headers.Authorization = `Bearer ${nextAccessToken}`;
        return axiosInstance(originalRequest);
      } catch {
        tokenStorage.clearTokens();
        unauthorizedHandler?.();
        return Promise.reject(new ApiError(401, defaultStatusMessage(401)));
      }
    }

    if (
      status === 401 &&
      !requestUrl.endsWith(API_ROUTE.AUTH.LOGIN.API) &&
      !requestUrl.endsWith(API_ROUTE.AUTH.ME.API)
    ) {
      tokenStorage.clearTokens();
      unauthorizedHandler?.();
    }

    const message =
      (typeof data?.message === "string" && data.message) ||
      (typeof data?.Message === "string" && data.Message) ||
      defaultStatusMessage(status);

    return Promise.reject(new ApiError(status, message));
  },
);

export default axiosInstance;
