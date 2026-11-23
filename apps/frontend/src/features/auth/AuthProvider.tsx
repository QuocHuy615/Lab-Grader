import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import * as api from "./api";
import type { Session } from "./types";

interface AuthState {
  session: Session | null;
  login(email: string, password: string): Promise<Session>;
  logout(): Promise<void>;
  clear(): void;
}
const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    if (!session) return;
    const timeout = setTimeout(
      () => setSession(null),
      Math.max(0, Date.parse(session.expiresAt) - Date.now()),
    );
    return () => clearTimeout(timeout);
  }, [session]);
  const state: AuthState = {
    session,
    async login(email, password) {
      const result = await api.login(email, password);
      setSession(result);
      return result;
    },
    async logout() {
      if (!session) return;
      await api.logout(session.token);
      setSession((current) =>
        current?.token === session.token ? null : current,
      );
    },
    clear() {
      setSession(null);
    },
  };
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const state = useContext(AuthContext);
  if (!state) throw new Error("AuthProvider is missing.");
  return state;
}
