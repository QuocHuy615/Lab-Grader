import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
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
    <button
      className="btn btn-outline"
      type="button"
      disabled={loading}
      onClick={loadMore}
    >
      Xem thêm
    </button>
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
    <div className="catalog-grid">
      {items.map((lab) => (
        <article className="form-card catalog-card" key={lab.labId}>
          <div className="catalog-toolbar">
            <span className={`catalog-status ${lab.availability}`}>
              {availabilityLabels[lab.availability]}
            </span>
            {lab.createdByMe && <span className="catalog-muted">Bạn tạo</span>}
          </div>
          <h2>
            <Link to={`/labs/${encodeURIComponent(lab.labId)}`}>
              {lab.title}
            </Link>
          </h2>
          <p>
            <Link to={`/classes/${encodeURIComponent(lab.classId)}`}>
              {lab.className}
            </Link>
          </p>
          <p className="catalog-muted">
            Mở: {dateTime(lab.opensAt)}
            <br />
            Hạn nộp: {dateTime(lab.deadline)}
          </p>
          <Link
            className="btn btn-outline"
            to={`/labs/${encodeURIComponent(lab.labId)}`}
          >
            Xem đề bài
          </Link>
        </article>
      ))}
    </div>
  );
}
