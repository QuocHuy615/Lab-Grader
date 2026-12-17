import type { Session, SessionUser } from "./types";

export const sessionStorageKey = "leetkob.session.v1";
interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type SessionCredential = Pick<Session, "token" | "expiresAt">;

export function browserSessionStorage(): StorageLike | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

export function clearSessionCredential(storage: StorageLike | undefined) {
  try {
    storage?.removeItem(sessionStorageKey);
  } catch {
    /* Memory-only fallback. */
  }
}

export function loadSessionCredential(
  storage: StorageLike | undefined,
): SessionCredential | null {
  try {
    const raw = storage?.getItem(sessionStorageKey);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (
      typeof value === "object" &&
      value !== null &&
      "token" in value &&
      "expiresAt" in value &&
      typeof value.token === "string" &&
      /^[A-Za-z0-9_-]{43}$/.test(value.token) &&
      typeof value.expiresAt === "string" &&
      Number.isFinite(Date.parse(value.expiresAt)) &&
      Date.parse(value.expiresAt) > Date.now()
    ) {
      return { token: value.token, expiresAt: value.expiresAt };
    }
  } catch {
    /* Invalid JSON or unavailable browser storage. */
  }
  clearSessionCredential(storage);
  return null;
}

export function saveSessionCredential(
  storage: StorageLike | undefined,
  value: SessionCredential,
) {
  try {
    storage?.setItem(
      sessionStorageKey,
      JSON.stringify({ token: value.token, expiresAt: value.expiresAt }),
    );
  } catch {
    /* Login remains usable in memory when storage is blocked. */
    clearSessionCredential(storage);
  }
}

export async function restoreSession(
  saved: SessionCredential,
  loadUser: (token: string, signal: AbortSignal) => Promise<SessionUser>,
  signal: AbortSignal,
): Promise<Session | null> {
  if (signal.aborted || Date.parse(saved.expiresAt) <= Date.now()) return null;
  const user = await loadUser(saved.token, signal);
  if (signal.aborted || Date.parse(saved.expiresAt) <= Date.now()) return null;
  return { ...saved, user };
}
