import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
  type ReactNode,
} from "react";
import * as api from "./api";
import type { Session } from "./types";
import { ApiError } from "../../lib/api-client";
import {
  browserSessionStorage,
  clearSessionCredential,
  loadSessionCredential,
  saveSessionCredential,
  restoreSession,
} from "./session.persistence";

interface AuthState {
  session: Session | null;
  login(email: string, password: string): Promise<Session>;
  logout(): Promise<void>;
  clear(): void;
}
const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const current = useRef<Session | null>(null);
  const cancelRestore = useRef<() => void>(() => {});
  const [restoring, setRestoring] = useState(true);
  const [restoreError, setRestoreError] = useState("");
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const clear = useCallback(() => {
    cancelRestore.current();
    clearSessionCredential(browserSessionStorage());
    current.current = null;
    setSession(null);
    setRestoring(false);
    setRestoreError("");
  }, []);
  useEffect(() => {
    const storage = browserSessionStorage();
    const saved = loadSessionCredential(storage);
    if (!saved) {
      setRestoreError("");
      setRestoring(false);
      return;
    }
    const controller = new AbortController();
    setRestoring(true);
    setRestoreError("");
    const timer = setTimeout(() => {
      controller.abort();
      setRestoring(false);
      setRestoreError(
        "Máy chủ chưa phản hồi khi khôi phục phiên. Hãy thử lại.",
      );
    }, 10_000);
    const cancel = () => {
      clearTimeout(timer);
      controller.abort();
    };
    cancelRestore.current = cancel;
    void restoreSession(saved, api.currentUser, controller.signal)
      .then((restored) => {
        if (controller.signal.aborted) return;
        clearTimeout(timer);
        if (!restored) clearSessionCredential(storage);
        current.current = restored;
        setSession(restored);
        setRestoring(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        clearTimeout(timer);
        if (error instanceof ApiError && error.status === 401) {
          clearSessionCredential(storage);
          current.current = null;
          setSession(null);
        } else {
          setRestoreError(
            "Chưa xác minh được phiên đăng nhập. Hãy kiểm tra kết nối và thử lại.",
          );
        }
        setRestoring(false);
      });
    return cancel;
  }, [restoreAttempt]);
  useEffect(() => {
    if (!session) return;
    const timeout = setTimeout(
      clear,
      Math.min(
        2_147_483_647,
        Math.max(0, Date.parse(session.expiresAt) - Date.now()),
      ),
    );
    return () => clearTimeout(timeout);
  }, [session, clear]);
  const state: AuthState = {
    session,
    async login(email, password) {
      const result = await api.login(email, password);
      cancelRestore.current();
      saveSessionCredential(browserSessionStorage(), result);
      current.current = result;
      setSession(result);
      setRestoring(false);
      setRestoreError("");
      return result;
    },
    async logout() {
      const active = current.current;
      if (!active) {
        clear();
        return;
      }
      await api.logout(active.token);
      if (current.current?.token === active.token) clear();
    },
    clear,
  };
  return (
    <AuthContext.Provider value={state}>
      {restoring || restoreError ? (
        <main className="main-viewport">
          <section className="form-card">
            <h1>Khôi phục phiên đăng nhập</h1>
            {restoring ? (
              <p role="status">Đang xác minh phiên với máy chủ…</p>
            ) : (
              <>
                <p role="alert">{restoreError}</p>
                <div className="catalog-toolbar">
                  <button
                    className="btn btn-primary"
                    type="button"
                    onClick={() => setRestoreAttempt((v) => v + 1)}
                  >
                    Thử lại
                  </button>
                  <button
                    className="btn btn-outline"
                    type="button"
                    onClick={clear}
                  >
                    Đăng nhập lại
                  </button>
                </div>
              </>
            )}
          </section>
        </main>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const state = useContext(AuthContext);
  if (!state) throw new Error("AuthProvider is missing.");
  return state;
}
