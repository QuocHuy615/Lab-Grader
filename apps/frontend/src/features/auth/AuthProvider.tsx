import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useMutationLogin, useMutationLogout } from "@/hooks";
import {
  ApiError,
  refreshAccessToken,
  setUnauthorizedHandler,
} from "@/services";
import { getCurrentUser } from "@/services/apis";
import { isTokenExpiring, tokenStorage } from "@/utils/tokenStorage";
import type { Session } from "./types";

interface AuthState {
  session: Session | null;
  login(email: string, password: string): Promise<Session>;
  logout(): Promise<void>;
  clear(): void;
}
const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const current = useRef<Session | null>(null);
  const cancelRestore = useRef<() => void>(() => {});
  const [restoring, setRestoring] = useState(true);
  const [restoreError, setRestoreError] = useState("");
  const [restoreAttempt, setRestoreAttempt] = useState(0);

  const loginMutation = useMutationLogin();
  const logoutMutation = useMutationLogout();

  const clear = useCallback(() => {
    cancelRestore.current();
    tokenStorage.clearTokens();
    current.current = null;
    setSession(null);
    setRestoring(false);
    setRestoreError("");
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setUnauthorizedHandler(clear);
    return () => setUnauthorizedHandler(null);
  }, [clear]);

  useEffect(() => {
    let accessToken = tokenStorage.getAccessToken();
    const refreshToken = tokenStorage.getRefreshToken();
    if (!accessToken && !refreshToken) {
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

    (async () => {
      if ((!accessToken || isTokenExpiring(accessToken)) && refreshToken) {
        accessToken = await refreshAccessToken();
      }
      if (!accessToken || controller.signal.aborted) {
        return null;
      }
      const user = await getCurrentUser(accessToken, controller.signal);
      if (controller.signal.aborted) return null;
      return {
        token: accessToken,
        accessToken,
        refreshToken: tokenStorage.getRefreshToken() ?? undefined,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        user,
      } satisfies Session;
    })()
      .then((restored) => {
        if (controller.signal.aborted) return;
        clearTimeout(timer);
        if (!restored) {
          tokenStorage.clearTokens();
        }
        current.current = restored;
        setSession(restored);
        setRestoring(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        clearTimeout(timer);
        if (error instanceof ApiError && error.status === 401) {
          tokenStorage.clearTokens();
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

  const state: AuthState = {
    session,
    async login(email, password) {
      const result = await loginMutation.mutateAsync({ email, password });
      cancelRestore.current();
      const accessToken = result.accessToken ?? result.token;
      tokenStorage.setAccessToken(accessToken);
      if (result.refreshToken) {
        tokenStorage.setRefreshToken(result.refreshToken);
      }
      const normalized: Session = {
        ...result,
        token: accessToken,
        accessToken,
      };
      current.current = normalized;
      setSession(normalized);
      setRestoring(false);
      setRestoreError("");
      return normalized;
    },

    async logout() {
      const active = current.current;
      if (!active) {
        clear();
        return;
      }
      await logoutMutation.mutateAsync(active.accessToken ?? active.token);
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
