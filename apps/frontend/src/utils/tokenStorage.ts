import { jwtDecode } from "jwt-decode";

const ACCESS_TOKEN_KEY = "access_token";
const REFRESH_TOKEN_KEY = "refresh_token";

let memoryAccessToken: string | null = null;
let memoryRefreshToken: string | null = null;

function safeGet(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    /* Fallback to in-memory storage when sessionStorage is blocked. */
  }
}

function safeRemove(key: string): void {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    /* Ignore unavailable sessionStorage. */
  }
}

export const tokenStorage = {
  getAccessToken(): string | null {
    return memoryAccessToken ?? safeGet(ACCESS_TOKEN_KEY);
  },

  setAccessToken(token: string): void {
    memoryAccessToken = token;
    safeSet(ACCESS_TOKEN_KEY, token);
  },

  getRefreshToken(): string | null {
    return memoryRefreshToken ?? safeGet(REFRESH_TOKEN_KEY);
  },

  setRefreshToken(token: string): void {
    memoryRefreshToken = token;
    safeSet(REFRESH_TOKEN_KEY, token);
  },

  clearTokens(): void {
    memoryAccessToken = null;
    memoryRefreshToken = null;
    safeRemove(ACCESS_TOKEN_KEY);
    safeRemove(REFRESH_TOKEN_KEY);
  },
};

export function isTokenExpiring(token: string): boolean {
  try {
    const { exp } = jwtDecode<{ exp?: number }>(token);
    if (typeof exp !== "number") return false;
    const currentTime = Date.now() / 1000;
    return exp - currentTime <= 60;
  } catch {
    return false;
  }
}
