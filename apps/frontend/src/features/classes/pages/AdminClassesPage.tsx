import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";
import { ApiError, requestJson } from "../../../lib/api-client";
import {
  ReadState,
  useCatalogList,
  useCatalogRead,
  dateTime,
} from "../../catalog/CatalogUi";
import type {
  AdminClassSummary,
  AssignedTa,
  TaAssignment,
} from "../admin.types";
import "../students.css";

function AdminGate({ children }: { children: (token: string) => ReactNode }) {
  const { session } = useAuth();
  const location = useLocation();
  if (!session)
    return (
      <section className="form-card">
        <h1>Đăng nhập để quản lý lớp</h1>
        <Link
          className="btn btn-primary"
          to="/login"
          state={{ returnTo: location.pathname }}
        >
          Đăng nhập
        </Link>
      </section>
    );
  if (session.user.role !== "admin")
    return (
      <section className="form-card">
        <h1>Chỉ dành cho quản trị viên</h1>
        <p>Bạn không có quyền phân công trợ giảng.</p>
      </section>
    );
  return children(session.token);
}
export function AdminClassesPage() {
  return (
    <AdminGate>
      {(token) => <AdminClassList key={token} token={token} />}
    </AdminGate>
  );
}
function More({
  list,
}: {
  list: {
    next: string | null;
    loading: boolean;
    error: string;
    loadMore: () => void;
  };
}) {
  return list.next && !list.error ? (
    <button
      type="button"
      className="btn btn-outline"
      disabled={list.loading}
      onClick={list.loadMore}
    >
      Xem thêm
    </button>
  ) : null;
}
function AdminClassList({ token }: { token: string }) {
  const list = useCatalogList<AdminClassSummary>("/admin/classes", token);
  return (
    <div className="space-y-6">
      <header className="page-header">
        <span className="eyebrow">QUẢN TRỊ LỚP HỌC</span>
        <h1>Phân công trợ giảng</h1>
        <p>Chọn lớp để xem và thêm trợ giảng phụ trách.</p>
      </header>
      <ReadState {...list} />
      {!list.loading && !list.error && !list.items.length && (
        <p>Chưa có lớp học.</p>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {list.items.map((c) => (
          <article className="form-card min-w-0" key={c.classId}>
            <h2 className="break-words">{c.name}</h2>
            <p>{c.taCount} trợ giảng được phân công</p>
            <Link
              className="btn btn-primary"
              to={`/admin/classes/${encodeURIComponent(c.classId)}`}
            >
              Quản lý trợ giảng
            </Link>
          </article>
        ))}
      </div>
      <More list={list} />
    </div>
  );
}
export function AdminClassTasPage() {
  const { classId = "" } = useParams();
  return (
    <AdminGate>
      {(token) => (
        <AdminClassTas
          key={`${token}:${classId}`}
          token={token}
          classId={classId}
        />
      )}
    </AdminGate>
  );
}
function AdminClassTas({ token, classId }: { token: string; classId: string }) {
  const auth = useAuth();
  const path = `/admin/classes/${encodeURIComponent(classId)}`;
  const detail = useCatalogRead<AdminClassSummary>(path, token);
  const list = useCatalogList<AssignedTa>(path + "/tas", token);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [denied, setDenied] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  // Both reads must authorize the admin/class before exposing a write form.
  const canManage = !denied && !!detail.data && !list.error;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !canManage || list.loading) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await requestJson<TaAssignment>(path + "/tas", {
        method: "POST",
        token,
        body: { email: email.trim() },
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setSuccess(
        result.added
          ? `Đã phân công ${result.ta.email} vào lớp.`
          : `${result.ta.email} đã được phân công vào lớp này.`,
      );
      setEmail("");
      list.refresh();
      detail.retry();
    } catch (failure: unknown) {
      if (controller.signal.aborted) return;
      if (failure instanceof ApiError && failure.status === 401) {
        auth.clear();
        return;
      }
      if (failure instanceof ApiError && failure.status === 403) {
        setDenied(true);
        setSuccess("");
        setError("Bạn không còn quyền phân công trợ giảng.");
      } else
        setError(
          failure instanceof ApiError && failure.status === 404
            ? "Không tìm thấy lớp hoặc tài khoản trợ giảng. Hãy dùng email tài khoản có vai trò trợ giảng."
            : failure instanceof ApiError && failure.status === 400
              ? "Email không hợp lệ. Vui lòng kiểm tra lại."
              : "Chưa xác nhận được kết quả phân công. Kiểm tra danh sách trước khi thử lại.",
        );
      list.refresh();
      detail.retry();
    } finally {
      if (pending.current === controller) pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <div className="space-y-6">
      <Link className="btn btn-outline" to="/admin/classes">
        ← Danh sách lớp
      </Link>
      <ReadState {...detail} />
      {!denied &&
        list.errorStatus !== 403 &&
        list.errorStatus !== 404 &&
        detail.data && (
          <header className="page-header">
            <span className="eyebrow">PHÂN CÔNG TRỢ GIẢNG</span>
            <h1 className="break-words">{detail.data.name}</h1>
            <p>{detail.data.taCount} trợ giảng được phân công</p>
          </header>
        )}
      <section
        className="form-card class-students"
        aria-label="Trợ giảng phụ trách"
      >
        <h2>Trợ giảng phụ trách</h2>
        <ReadState {...list} />
        {canManage && (
          <>
            <p>
              Thêm trợ giảng đã có tài khoản bằng email. Một lớp có thể có nhiều
              trợ giảng.
            </p>
            <form onSubmit={submit} className="class-student-form">
              <div className="form-group">
                <label htmlFor="class-ta-email">Email trợ giảng</label>
                <input
                  id="class-ta-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  maxLength={254}
                  required
                  autoComplete="off"
                  disabled={busy}
                  placeholder="ta@example.test"
                />
              </div>
              <button
                className="btn btn-primary"
                type="submit"
                disabled={busy || list.loading || !email.trim()}
              >
                {busy ? "Đang phân công…" : "Thêm trợ giảng"}
              </button>
            </form>
            {success && (
              <p role="status" className="class-student-success">
                {success}
              </p>
            )}
            {!list.loading && !list.error && !list.items.length && (
              <p>Lớp chưa có trợ giảng.</p>
            )}
            {!!list.items.length && (
              <div className="overflow-x-auto">
                <table className="class-roster-table">
                  <caption>Danh sách trợ giảng của lớp</caption>
                  <thead>
                    <tr>
                      <th scope="col">Email</th>
                      <th scope="col">Ngày phân công</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.items.map((ta) => (
                      <tr key={ta.userId}>
                        <td className="break-all">{ta.email}</td>
                        <td>{dateTime(ta.assignedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <More list={list} />
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  );
}
