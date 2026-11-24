import { requestJson } from "../../lib/api-client";
import type { Session, SessionUser } from "./types";

export const login = (email: string, password: string) =>
  requestJson<Session>("/auth/login", {
    method: "POST",
    body: { email, password },
  });
export const logout = (token: string) =>
  requestJson<void>("/auth/logout", { method: "POST", token });
export const currentUser = (token: string, signal?: AbortSignal) =>
  requestJson<SessionUser>("/auth/me", { token, signal });
