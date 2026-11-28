import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";
import { ApiError } from "../../../services";
import {
  useInfiniteAdminClasses,
  useInfiniteAdminClassTas,
  useMutationAssignClassTa,
  useQueryAdminClassDetail,
} from "../../../hooks";
import { apiErrorMessage, ReadState, dateTime } from "../../catalog/CatalogUi";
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
  const query = useInfiniteAdminClasses(token);
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const lastPage = query.data?.pages[query.data.pages.length - 1];
  const next = lastPage?.nextCursor ?? null;
  const loading = query.isLoading || query.isFetchingNextPage;
  const error = query.isError ? apiErrorMessage(query.error) : "";
  return (
    <div className="space-y-6">
      <header className="page-header">
        <span className="eyebrow">QUẢN TRỊ LỚP HỌC</span>
        <h1>Phân công trợ giảng</h1>
        <p>Chọn lớp để xem và thêm trợ giảng phụ trách.</p>
      </header>
      <ReadState
        loading={loading}
        error={error}
        retry={() => void query.refetch()}
      />
      {!loading && !error && !items.length && <p>Chưa có lớp học.</p>}
      {!!items.length && (
        <div className="bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-50/80 text-xs text-slate-500 font-semibold uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th scope="col" className="px-5 py-3.5 whitespace-nowrap">
                    Tên lớp học
                  </th>
                  <th scope="col" className="px-5 py-3.5 whitespace-nowrap">
                    Mã lớp
                  </th>
                  <th scope="col" className="px-5 py-3.5 whitespace-nowrap">
                    Trợ giảng phân công
                  </th>
                  <th
                    scope="col"
                    className="px-5 py-3.5 text-right whitespace-nowrap"
                  >
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((c) => (
                  <tr
                    key={c.classId}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {c.name}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap font-mono text-xs text-slate-600">
                      {c.classId}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-xs text-slate-600">
                      {c.taCount} trợ giảng
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-right">
                      <Link
                        className="inline-flex items-center px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors"
                        to={`/admin/classes/${encodeURIComponent(c.classId)}`}
                      >
                        Quản lý trợ giảng
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <More
        list={{
          next,
          loading,
          error,
          loadMore: () => void query.fetchNextPage(),
        }}
      />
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
  const detailQuery = useQueryAdminClassDetail(classId, token);
  const listQuery = useInfiniteAdminClassTas(classId, token);
  const assignMutation = useMutationAssignClassTa(classId);

  const rawItems = listQuery.data?.pages.flatMap((p) => p.items) ?? [];
  const lastPage = listQuery.data?.pages[listQuery.data.pages.length - 1];
  const next = lastPage?.nextCursor ?? null;
  const listLoading = listQuery.isLoading || listQuery.isFetchingNextPage;
  const listErrorStatus =
    listQuery.error instanceof ApiError ? listQuery.error.status : null;
  const listError = listQuery.isError ? apiErrorMessage(listQuery.error) : "";
  const items =
    listErrorStatus === 403 || listErrorStatus === 404 ? [] : rawItems;

  const detailError = detailQuery.isError
    ? apiErrorMessage(detailQuery.error)
    : "";

  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [denied, setDenied] = useState(false);

  const busy = assignMutation.isPending;
  // Both reads must authorize the admin/class before exposing a write form.
  const canManage = !denied && !!detailQuery.data && !listError;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canManage || listLoading) return;
    setError("");
    setSuccess("");
    try {
      const result = await assignMutation.mutateAsync(email.trim());
      setSuccess(
        result.added
          ? `Đã phân công ${result.ta.email} vào lớp.`
          : `${result.ta.email} đã được phân công vào lớp này.`,
      );
      setEmail("");
    } catch (failure: unknown) {
      if (failure instanceof ApiError && failure.status === 401) {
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
      void listQuery.refetch();
      void detailQuery.refetch();
    }
  }
  return (
    <div className="space-y-6">
      <Link className="btn btn-outline" to="/admin/classes">
        ← Danh sách lớp
      </Link>
      <ReadState
        loading={detailQuery.isLoading}
        error={detailError}
        retry={() => void detailQuery.refetch()}
      />
      {!denied &&
        listErrorStatus !== 403 &&
        listErrorStatus !== 404 &&
        detailQuery.data && (
          <header className="page-header">
            <span className="eyebrow">PHÂN CÔNG TRỢ GIẢNG</span>
            <h1 className="break-words">{detailQuery.data.name}</h1>
            <p>{detailQuery.data.taCount} trợ giảng được phân công</p>
          </header>
        )}
      <section
        className="form-card class-students"
        aria-label="Trợ giảng phụ trách"
      >
        <h2>Trợ giảng phụ trách</h2>
        <ReadState
          loading={listLoading}
          error={listError}
          retry={() => void listQuery.refetch()}
        />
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
                disabled={busy || listLoading || !email.trim()}
              >
                {busy ? "Đang phân công…" : "Thêm trợ giảng"}
              </button>
            </form>
            {success && (
              <p role="status" className="class-student-success">
                {success}
              </p>
            )}
            {!listLoading && !listError && !items.length && (
              <p>Lớp chưa có trợ giảng.</p>
            )}
            {!!items.length && (
              <div className="overflow-x-auto">
                <table className="class-roster-table">
                  <caption>Danh sách trợ giảng của lớp</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="whitespace-nowrap">
                        Mã số
                      </th>
                      <th scope="col" className="whitespace-nowrap">
                        Họ và tên
                      </th>
                      <th scope="col" className="whitespace-nowrap">
                        Email
                      </th>
                      <th scope="col" className="whitespace-nowrap">
                        Ngày phân công
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((ta) => (
                      <tr key={ta.userId}>
                        <td className="font-mono text-xs whitespace-nowrap">
                          {ta.userCode || "—"}
                        </td>
                        <td className="whitespace-nowrap">
                          {ta.fullName || "—"}
                        </td>
                        <td className="whitespace-nowrap">{ta.email}</td>
                        <td className="whitespace-nowrap">
                          {dateTime(ta.assignedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <More
              list={{
                next,
                loading: listLoading,
                error: listError,
                loadMore: () => void listQuery.fetchNextPage(),
              }}
            />
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  );
}
