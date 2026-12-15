import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { Plus, RotateCcw } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { ApiError } from "../../../services";
import {
  useInfiniteAdminClasses,
  useInfiniteAdminClassTas,
  useMutationAssignClassTa,
  useMutationCreateAdminClass,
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
  const createClassMutation = useMutationCreateAdminClass();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [classId, setClassId] = useState("");
  const [className, setClassName] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const lastPage = query.data?.pages[query.data.pages.length - 1];
  const next = lastPage?.nextCursor ?? null;
  const loading = query.isLoading || query.isFetchingNextPage;
  const error = query.isError ? apiErrorMessage(query.error) : "";

  async function handleCreateClass(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const created = await createClassMutation.mutateAsync({
        classId: classId.trim().toLowerCase(),
        name: className.trim(),
      });
      setClassId("");
      setClassName("");
      setShowCreateForm(false);
      setFeedback({
        type: "success",
        text: `Đã tạo lớp học ${created.name} (${created.classId}).`,
      });
    } catch (failure) {
      const text =
        failure instanceof ApiError
          ? failure.message
          : "Không thể tạo lớp học mới. Vui lòng thử lại.";
      setFeedback({ type: "error", text });
    }
  }

  return (
    <div className="space-y-6">
      <header className="page-header flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">QUẢN TRỊ LỚP HỌC</span>
          <h1>Quản lý lớp & Phân công trợ giảng</h1>
          <p>
            Tạo lớp học mới hoặc chọn lớp để xem và thêm trợ giảng phụ trách.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCreateForm((prev) => !prev)}
            className={
              "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-emerald-600 " +
              "hover:bg-emerald-700 text-xs font-semibold text-white shadow-xs " +
              "transition-colors cursor-pointer"
            }
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tạo lớp học mới</span>
          </button>
          <button
            type="button"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
            className={
              "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border " +
              "border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold " +
              "text-slate-700 shadow-xs transition-colors cursor-pointer"
            }
          >
            <RotateCcw
              className={`w-3.5 h-3.5 ${query.isFetching ? "animate-spin text-emerald-600" : "text-slate-500"}`}
            />
            <span>Làm mới</span>
          </button>
        </div>
      </header>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`rounded-lg border px-4 py-3 text-xs font-medium ${
            feedback.type === "error"
              ? "bg-rose-50 border-rose-200 text-rose-800"
              : "bg-emerald-50 border-emerald-200 text-emerald-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {showCreateForm && (
        <form
          onSubmit={(e) => void handleCreateClass(e)}
          className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900 m-0">
              Tạo lớp học mới
            </h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-700 cursor-pointer"
            >
              Đóng
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="form-group m-0">
              <label htmlFor="new-class-id">Mã lớp (classId) *</label>
              <input
                id="new-class-id"
                type="text"
                required
                pattern="^class-[a-z0-9][a-z0-9-]{0,59}$"
                title="Bắt đầu bằng 'class-', chỉ gồm chữ thường, số và dấu gạch ngang (-)"
                placeholder="vd: class-23clc01"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                disabled={createClassMutation.isPending}
              />
              <span className="text-[11px] text-slate-500 mt-1 block">
                Bắt đầu bằng <code>class-</code>, chỉ gồm chữ thường, số và dấu{" "}
                <code>-</code>.
              </span>
            </div>

            <div className="form-group m-0">
              <label htmlFor="new-class-name">Tên lớp học *</label>
              <input
                id="new-class-name"
                type="text"
                required
                maxLength={200}
                placeholder="vd: 23CLC01 - Web Nâng Cao"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                disabled={createClassMutation.isPending}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              disabled={createClassMutation.isPending}
              className={
                "px-3.5 py-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 " +
                "text-xs font-semibold text-slate-700 cursor-pointer"
              }
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={createClassMutation.isPending}
              className={
                "px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-xs " +
                "font-semibold text-white cursor-pointer disabled:opacity-60"
              }
            >
              {createClassMutation.isPending ? "Đang tạo..." : "Tạo lớp học"}
            </button>
          </div>
        </form>
      )}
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
              <thead
                className={
                  "bg-slate-50/80 text-xs text-slate-500 font-semibold uppercase " +
                  "tracking-wider border-b border-slate-200"
                }
              >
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
                        className={
                          "inline-flex items-center px-3 py-1.5 rounded-md bg-emerald-600 " +
                          "hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs " +
                          "transition-colors"
                        }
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
