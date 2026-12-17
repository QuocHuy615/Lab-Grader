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
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { isTokenExpiring, tokenStorage } from "@/utils/tokenStorage";
import {
  selectSessionProfile,
  selectSessionRestoration,
  setSessionProfile,
  setSessionRestoration,
  type SessionProfile,
} from "./authSlice";

interface AuthActions {
  getSessionToken(): string | null;
  login(email: string, password: string): Promise<SessionProfile>;
  logout(): Promise<void>;
  clear(): void;
}
const AuthContext = createContext<AuthActions | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const dispatch = useAppDispatch();
  const restoration = useAppSelector(selectSessionRestoration);
  // Keep the session's original token for existing explicit API calls and keys.
  const sessionToken = useRef<string | null>(null);
  const cancelRestore = useRef<() => void>(() => {});
  const [restoreAttempt, setRestoreAttempt] = useState(0);

  const loginMutation = useMutationLogin();
  const logoutMutation = useMutationLogout();

  const clear = useCallback(() => {
    cancelRestore.current();
    tokenStorage.clearTokens();
    sessionToken.current = null;
    queryClient.clear();
    dispatch(setSessionProfile(null));
  }, [dispatch, queryClient]);

  useEffect(() => {
    setUnauthorizedHandler(clear);
    return () => setUnauthorizedHandler(null);
  }, [clear]);

  useEffect(() => {
    let accessToken = tokenStorage.getAccessToken();
    const refreshToken = tokenStorage.getRefreshToken();
    if (!accessToken && !refreshToken) {
      dispatch(setSessionProfile(null));
      return;
    }

    const controller = new AbortController();
    dispatch(setSessionRestoration({ status: "restoring" }));
    const timer = setTimeout(() => {
      controller.abort();
      dispatch(
        setSessionRestoration({
          status: "failed",
          message: "Máy chủ chưa phản hồi khi khôi phục phiên. Hãy thử lại.",
        }),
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
        profile: {
          expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          user,
        },
      };
    })()
      .then((restored) => {
        if (controller.signal.aborted) return;
        clearTimeout(timer);
        if (!restored) {
          tokenStorage.clearTokens();
        }
        sessionToken.current = restored?.token ?? null;
        dispatch(setSessionProfile(restored?.profile ?? null));
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        clearTimeout(timer);
        if (error instanceof ApiError && error.status === 401) {
          clear();
        } else {
          dispatch(
            setSessionRestoration({
              status: "failed",
              message:
                "Chưa xác minh được phiên đăng nhập. Hãy kiểm tra kết nối và thử lại.",
            }),
          );
        }
      });
    return cancel;
  }, [clear, dispatch, restoreAttempt]);

  const actions: AuthActions = {
    getSessionToken: () => sessionToken.current,
    async login(email, password) {
      const result = await loginMutation.mutateAsync({ email, password });
      cancelRestore.current();
      const accessToken = result.accessToken ?? result.token;
      tokenStorage.setAccessToken(accessToken);
      if (result.refreshToken) {
        tokenStorage.setRefreshToken(result.refreshToken);
      }
      const profile: SessionProfile = {
        user: result.user,
        expiresAt: result.expiresAt,
      };
      sessionToken.current = accessToken;
      dispatch(setSessionProfile(profile));
      return profile;
    },

    async logout() {
      const active = sessionToken.current;
      if (!active) {
        clear();
        return;
      }
      await logoutMutation.mutateAsync(active);
      if (sessionToken.current === active) clear();
    },
    clear,
  };
  return (
    <AuthContext.Provider value={actions}>
      {restoration.status !== "ready" ? (
        <main className="main-viewport">
          <section className="form-card">
            <h1>Khôi phục phiên đăng nhập</h1>
            {restoration.status === "failed" ? (
              <>
                <p role="alert">{restoration.message}</p>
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
            ) : (
              <p role="status">Đang xác minh phiên với máy chủ…</p>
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
  const actions = useContext(AuthContext);
  const profile = useAppSelector(selectSessionProfile);
  if (!actions) throw new Error("AuthProvider is missing.");
  const { getSessionToken, ...commands } = actions;
  const token = getSessionToken();
  return {
    ...commands,
    session: profile && token ? { ...profile, token } : null,
  };
}
