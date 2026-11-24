import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Calendar,
  Clock,
  UserCheck,
  GraduationCap,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { ApiError, requestJson } from "../../lib/api-client";
import type { CatalogPage, LabSummary } from "./types";
import "./catalog.css";

export function CatalogGate({
  children,
}: {
  children: (token: string, role: "student" | "ta") => ReactNode;
}) {
  const { session } = useAuth();
  const location = useLocation();
  if (!session)
    return (
      <section className="form-card">
        <h1>Đăng nhập để xem lớp và bài lab</h1>
        <p>Dùng tài khoản sinh viên hoặc TA được phân công vào lớp.</p>
        <Link
          className="btn btn-primary"
          to="/login"
          state={{ returnTo: location.pathname + location.search }}
        >
          Đăng nhập
        </Link>
      </section>
    );
  if (session.user.role !== "student" && session.user.role !== "ta")
    return (
      <section className="form-card">
        <h1>Không gian của sinh viên và TA</h1>
        <p>Tài khoản hiện tại không có quyền truy cập danh mục này.</p>
      </section>
    );
  return children(session.token, session.user.role);
}
function message(error: unknown) {
  return error instanceof ApiError && error.status === 404
    ? "Không tìm thấy nội dung hoặc bạn không còn quyền truy cập."
    : error instanceof ApiError
      ? error.message
      : "Không tải được dữ liệu. Hãy kiểm tra kết nối và thử lại.";
}
export function ReadState({
  loading,
  error,
  retry,
}: {
  loading: boolean;
  error: string;
  retry: () => void;
}) {
  return (
    <>
      {loading && <p role="status">Đang tải dữ liệu…</p>}
      {error && (
        <div className="catalog-error" role="alert">
          <p>{error}</p>
          <button className="btn btn-outline" type="button" onClick={retry}>
            Thử lại
          </button>
        </div>
      )}
    </>
  );
}
export function useCatalogRead<T>(
  path: string,
  token: string,
  retainDuringRefresh = false,
) {
  const auth = useAuth();
  const [epoch, setEpoch] = useState(0);
  const [state, setState] = useState<{
    path: string;
    token: string;
    data: T | null;
    loading: boolean;
    error: string;
  }>({ path, token, data: null, loading: true, error: "" });
  useEffect(() => {
    const controller = new AbortController();
    setState((previous) =>
      retainDuringRefresh && previous.path === path && previous.token === token
        ? { ...previous, loading: true, error: "" }
        : { path, token, data: null, loading: true, error: "" },
    );
    void requestJson<T>(path, { token, signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted)
          setState({ path, token, data, loading: false, error: "" });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) auth.clear();
        setState({
          path,
          token,
          data: null,
          loading: false,
          error: message(error),
        });
      });
    return () => controller.abort();
  }, [path, token, epoch, retainDuringRefresh]);
  return {
    ...(state.path === path && state.token === token
      ? state
      : { data: null, loading: true, error: "" }),
    retry: () => setEpoch((v) => v + 1),
  };
}
// Mount each list with a key containing token and base path, so a filter/session
// change cannot briefly expose rows from the previous list.
export function useCatalogList<T>(path: string, token: string) {
  const auth = useAuth();
  const [items, setItems] = useState<T[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [epoch, setEpoch] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setErrorStatus(null);
    const url =
      path +
      (cursor
        ? `${path.includes("?") ? "&" : "?"}after=${encodeURIComponent(cursor)}`
        : "");
    void requestJson<CatalogPage<T>>(url, { token, signal: controller.signal })
      .then((page) => {
        if (controller.signal.aborted) return;
        setItems((previous) =>
          cursor ? [...previous, ...page.items] : page.items,
        );
        setNext(page.nextCursor);
        setLoading(false);
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        if (failure instanceof ApiError && failure.status === 401) auth.clear();
        // A revoked permission must remove already-loaded class data as well.
        if (
          failure instanceof ApiError &&
          [403, 404].includes(failure.status)
        ) {
          setItems([]);
          setNext(null);
        }
        setError(message(failure));
        setErrorStatus(failure instanceof ApiError ? failure.status : null);
        setLoading(false);
      });
    return () => controller.abort();
  }, [path, token, cursor, epoch]);
  return {
    items,
    loading,
    error,
    errorStatus,
    next,
    retry: () => setEpoch((v) => v + 1),
    refresh: () => {
      setItems([]);
      setNext(null);
      setCursor(null);
      setEpoch((v) => v + 1);
    },
    loadMore: () => {
      if (!loading && next) setCursor(next);
    },
  };
}
export function MoreButton({
  next,
  loading,
  error,
  loadMore,
}: {
  next: string | null;
  loading: boolean;
  error: string;
  loadMore: () => void;
}) {
  return next && !error ? (
    <div className="flex justify-center pt-2">
      <button
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-xs transition-colors cursor-pointer"
        type="button"
        disabled={loading}
        onClick={loadMore}
      >
        {loading ? (
          <RotateCcw className="w-3.5 h-3.5 animate-spin text-emerald-600" />
        ) : null}
        <span>Xem thêm bài lab</span>
      </button>
    </div>
  ) : null;
}
export const availabilityLabels = {
  upcoming: "Chưa mở",
  open: "Đang nhận bài",
  closed: "Đã hết hạn",
};
export function dateTime(value: string) {
  return new Date(value).toLocaleString("vi-VN");
}
export function LabCards({ items }: { items: LabSummary[] }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {items.map((lab) => (
        <article
          key={lab.labId}
          className="bg-white rounded-lg border border-slate-200/90 shadow-xs hover:shadow-md hover:border-slate-300 transition-all duration-200 flex flex-col justify-between p-6 group hover:-translate-y-0.5"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-3.5">
              {lab.availability === "open" ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
                  Đang nhận bài
                </span>
              ) : lab.availability === "closed" ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap">
                  <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                  Đã hết hạn
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                  <Calendar className="w-3 h-3 text-amber-500 shrink-0" />
                  Chưa mở
                </span>
              )}
              {lab.createdByMe && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded whitespace-nowrap">
                  <UserCheck className="w-3 h-3 text-emerald-600" />
                  Bạn tạo
                </span>
              )}
            </div>

            <h2 className="text-base font-bold text-slate-900 group-hover:text-emerald-700 transition-colors line-clamp-2 leading-snug m-0">
              <Link to={`/labs/${encodeURIComponent(lab.labId)}`}>
                {lab.title}
              </Link>
            </h2>

            <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-2 mb-4">
              <GraduationCap className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <Link
                to={`/classes/${encodeURIComponent(lab.classId)}`}
                className="hover:text-emerald-700 hover:underline font-medium"
              >
                {lab.className}
              </Link>
            </div>

            <div className="bg-slate-50/80 rounded-md p-3 border border-slate-100 text-xs text-slate-600 space-y-2 mb-5">
              <div className="flex items-center justify-between">
                <span className="text-slate-400 flex items-center gap-1 text-[11px]">
                  <Calendar className="w-3 h-3 text-slate-400" /> Mở:
                </span>
                <span className="font-medium text-slate-700 font-mono text-[11px]">
                  {dateTime(lab.opensAt)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400 flex items-center gap-1 text-[11px]">
                  <Clock className="w-3 h-3 text-slate-400" /> Hạn nộp:
                </span>
                <span
                  className={`font-mono text-[11px] font-medium ${
                    lab.availability === "closed"
                      ? "text-slate-500"
                      : "text-emerald-700 font-semibold"
                  }`}
                >
                  {dateTime(lab.deadline)}
                </span>
              </div>
            </div>
          </div>

          <div>
            <Link
              className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md text-xs font-semibold shadow-xs transition-all cursor-pointer ${
                lab.availability === "open"
                  ? "bg-emerald-600 hover:bg-emerald-700 !bg-emerald-600 hover:!bg-emerald-700 !text-white shadow-emerald-700/10"
                  : lab.availability === "closed"
                    ? "bg-slate-700 hover:bg-slate-800 !bg-slate-700 hover:!bg-slate-800 !text-white"
                    : "bg-slate-100 hover:bg-slate-200 !bg-slate-100 hover:!bg-slate-200 !text-slate-800 border border-slate-300"
              }`}
              style={{
                color: lab.availability === "upcoming" ? "#1e293b" : "#ffffff",
              }}
              to={`/labs/${encodeURIComponent(lab.labId)}`}
            >
              <span
                style={{
                  color:
                    lab.availability === "upcoming" ? "#1e293b" : "#ffffff",
                }}
              >
                {lab.availability === "closed"
                  ? "Xem đề bài (Đã hết hạn)"
                  : lab.availability === "upcoming"
                    ? "Xem đề bài (Chưa mở)"
                    : "Xem đề bài & Nộp bài"}
              </span>
              <ArrowRight
                className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5"
                style={{
                  color:
                    lab.availability === "upcoming" ? "#1e293b" : "#ffffff",
                }}
              />
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}
