const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "/api").replace(
  /\/$/,
  "",
);

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function requestJson<T>(
  path: string,
  options: {
    method?: "GET" | "POST";
    token?: string;
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, {
    method: options.method ?? "GET",
    cache: "no-store",
    signal: options.signal,
    headers: {
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  if (!response.ok) {
    const message =
      response.status === 401
        ? "Email, mật khẩu hoặc phiên đăng nhập không hợp lệ."
        : response.status === 403
          ? "Bạn không có quyền thực hiện thao tác này."
          : response.status === 429
            ? "Bạn đã thử đăng nhập quá nhiều lần. Vui lòng chờ một phút."
            : `Yêu cầu không thành công (${response.status}).`;
    throw new ApiError(response.status, message);
  }
  return response.status === 204
    ? (undefined as T)
    : (response.json() as Promise<T>);
}

// Tokens are supplied explicitly; do not store credentials in browser env vars.
export async function apiRequest<T>(
  path: string,
  token: string,
  signal?: AbortSignal,
): Promise<T> {
  return requestJson<T>(path, { token, signal });
}
