import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Lock,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Unlock,
  UserCog,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  apiErrorMessage,
  dateTime,
  ReadState,
} from "@/features/catalog/CatalogUi";
import type {
  AdminUserItem,
  UserLockStatusFilter,
  UserRole,
} from "@/features/users/types";
import {
  useMutationCreateAdminUser,
  useMutationSetUserLock,
  useQueryAdminUsers,
} from "@/hooks";
import { ApiError } from "@/services";

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

const roleLabel: Record<UserRole, string> = {
  admin: "Quản trị viên",
  ta: "Trợ giảng",
  student: "Sinh viên",
};

const roleBadgeClass: Record<UserRole, string> = {
  admin: "bg-purple-50 text-purple-700 border-purple-200",
  ta: "bg-emerald-50 text-emerald-700 border-emerald-200",
  student: "bg-sky-50 text-sky-700 border-sky-200",
};

function AdminGate({
  children,
}: {
  children: (token: string, actorId: string) => ReactNode;
}) {
  const { session } = useAuth();
  const location = useLocation();
  if (!session) {
    return (
      <section className="form-card">
        <h1>Đăng nhập để quản lý tài khoản</h1>
        <Link
          className="btn btn-primary"
          to="/login"
          state={{ returnTo: location.pathname }}
        >
          Đăng nhập
        </Link>
      </section>
    );
  }
  if (session.user.role !== "admin") {
    return (
      <section className="form-card">
        <h1>Chỉ dành cho quản trị viên</h1>
        <p>Bạn không có quyền quản lý tài khoản người dùng.</p>
      </section>
    );
  }
  return children(session.token, session.user.userId);
}

export function AdminUsersPage() {
  return (
    <AdminGate>
      {(token, actorId) => (
        <AdminUsersContent key={token} token={token} actorId={actorId} />
      )}
    </AdminGate>
  );
}

function AdminUsersContent({
  token,
  actorId,
}: {
  token: string;
  actorId: string;
}) {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"" | UserRole>("");
  const [statusFilter, setStatusFilter] = useState<"" | UserLockStatusFilter>(
    "",
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("student");
  const [newFullName, setNewFullName] = useState("");
  const [newUserCode, setNewUserCode] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const usersQuery = useQueryAdminUsers(
    {
      search: debouncedSearch || undefined,
      role: roleFilter || undefined,
      status: statusFilter || undefined,
      page,
      pageSize,
    },
    token,
  );
  const lockMutation = useMutationSetUserLock();
  const createUserMutation = useMutationCreateAdminUser();

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const created = await createUserMutation.mutateAsync({
        email: newEmail.trim().toLowerCase(),
        password: newPassword,
        role: newRole,
        ...(newFullName.trim() ? { fullName: newFullName.trim() } : {}),
        ...(newUserCode.trim() ? { userCode: newUserCode.trim() } : {}),
      });
      setNewEmail("");
      setNewPassword("");
      setNewRole("student");
      setNewFullName("");
      setNewUserCode("");
      setShowCreateForm(false);
      setPage(1);
      setFeedback({
        type: "success",
        text: `Đã tạo tài khoản ${created.email} (${roleLabel[created.role]}).`,
      });
    } catch (failure) {
      const text =
        failure instanceof ApiError
          ? failure.message
          : "Không thể tạo tài khoản mới. Vui lòng thử lại.";
      setFeedback({ type: "error", text });
    }
  }

  const data = usersQuery.data;
  const items = data?.items ?? [];
  const pagination = data?.pagination;
  const loading = usersQuery.isLoading;
  const error = usersQuery.isError ? apiErrorMessage(usersQuery.error) : "";

  async function handleToggleLock(user: AdminUserItem) {
    if (user.userId === actorId || lockMutation.isPending) return;
    setFeedback(null);
    setPendingUserId(user.userId);
    try {
      const updated = await lockMutation.mutateAsync({
        userId: user.userId,
        locked: !user.isLocked,
      });
      setFeedback({
        type: "success",
        text: updated.isLocked
          ? `Đã khóa tài khoản ${updated.email}.`
          : `Đã mở khóa tài khoản ${updated.email}.`,
      });
    } catch (failure) {
      const text =
        failure instanceof ApiError
          ? failure.message
          : "Không thể cập nhật trạng thái tài khoản. Vui lòng thử lại.";
      setFeedback({ type: "error", text });
    } finally {
      setPendingUserId(null);
    }
  }

  function resetFilters() {
    setSearchInput("");
    setDebouncedSearch("");
    setRoleFilter("");
    setStatusFilter("");
    setPage(1);
  }

  const hasFilters = Boolean(searchInput || roleFilter || statusFilter);

  return (
    <div className="space-y-6">
      <header className="page-header flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">QUẢN TRỊ HỆ THỐNG</span>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5 m-0">
            <UserCog className="w-6 h-6 text-emerald-600" />
            <span>Quản lý tài khoản</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1 mb-0">
            Tìm kiếm, lọc theo vai trò/trạng thái và khóa hoặc mở khóa tài khoản
            người dùng.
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
            <span>Tạo tài khoản mới</span>
          </button>

          <button
            type="button"
            onClick={() => void usersQuery.refetch()}
            disabled={usersQuery.isFetching}
            className={
              "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border " +
              "border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold " +
              "text-slate-700 shadow-xs transition-colors cursor-pointer"
            }
          >
            <RotateCcw
              className={`w-3.5 h-3.5 ${usersQuery.isFetching ? "animate-spin text-emerald-600" : "text-slate-500"}`}
            />
            <span>Làm mới</span>
          </button>
        </div>
      </header>

      {showCreateForm && (
        <form
          onSubmit={(e) => void handleCreateUser(e)}
          className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 m-0">
              <UserPlus className="w-4 h-4 text-emerald-600" />
              <span>Thêm tài khoản người dùng mới</span>
            </h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-700 cursor-pointer"
            >
              Đóng
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="form-group m-0">
              <label htmlFor="new-user-email">Email *</label>
              <input
                id="new-user-email"
                type="email"
                required
                placeholder="vd: student3@leetkob.test"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                disabled={createUserMutation.isPending}
              />
            </div>

            <div className="form-group m-0">
              <label htmlFor="new-user-password">
                Mật khẩu (tối thiểu 6 ký tự) *
              </label>
              <input
                id="new-user-password"
                type="password"
                required
                minLength={6}
                maxLength={128}
                placeholder="Nhập mật khẩu..."
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={createUserMutation.isPending}
              />
            </div>

            <div className="form-group m-0">
              <label htmlFor="new-user-role">Vai trò *</label>
              <select
                id="new-user-role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                disabled={createUserMutation.isPending}
              >
                <option value="student">Sinh viên</option>
                <option value="ta">Trợ giảng</option>
                <option value="admin">Quản trị viên</option>
              </select>
            </div>

            <div className="form-group m-0">
              <label htmlFor="new-user-fullname">Họ và tên</label>
              <input
                id="new-user-fullname"
                type="text"
                maxLength={120}
                placeholder="vd: Nguyễn Văn A"
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                disabled={createUserMutation.isPending}
              />
            </div>

            <div className="form-group m-0">
              <label htmlFor="new-user-code">
                Mã người dùng (MSSV / Mã GV)
              </label>
              <input
                id="new-user-code"
                type="text"
                maxLength={32}
                placeholder="vd: 23120003 hoặc GV003"
                value={newUserCode}
                onChange={(e) => setNewUserCode(e.target.value)}
                disabled={createUserMutation.isPending}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              disabled={createUserMutation.isPending}
              className={
                "px-3.5 py-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 " +
                "text-xs font-semibold text-slate-700 cursor-pointer"
              }
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={createUserMutation.isPending}
              className={
                "px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-xs " +
                "font-semibold text-white cursor-pointer disabled:opacity-60"
              }
            >
              {createUserMutation.isPending ? "Đang tạo..." : "Tạo tài khoản"}
            </button>
          </div>
        </form>
      )}

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`rounded-lg border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
            feedback.type === "error"
              ? "bg-rose-50 border-rose-200 text-rose-800"
              : "bg-emerald-50 border-emerald-200 text-emerald-800"
          }`}
        >
          {feedback.type === "error" ? (
            <ShieldAlert className="w-4 h-4 shrink-0 text-rose-600" />
          ) : (
            <Unlock className="w-4 h-4 shrink-0 text-emerald-600" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Search & Filters */}
      <div
        className={
          "bg-white rounded-lg border border-slate-200 p-3.5 shadow-xs flex flex-col " +
          "md:flex-row md:items-center gap-2.5"
        }
      >
        <div className="relative flex-1 min-w-0">
          <Search
            className={
              "w-4 h-4 text-slate-400 absolute left-3 top-1/2 " +
              "-translate-y-1/2 pointer-events-none"
            }
          />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm theo mã số, họ tên, email…"
            aria-label="Tìm theo mã số, họ tên, email"
            style={{ paddingLeft: "36px" }}
            className={
              "w-full pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md " +
              "focus:bg-white focus:outline-none focus:border-emerald-600 " +
              "transition-colors"
            }
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Lọc theo vai trò"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as "" | UserRole);
              setPage(1);
            }}
            style={{ width: "auto" }}
            className={
              "!w-auto px-3 py-2 text-xs bg-white border border-slate-200 rounded-md " +
              "text-slate-700 focus:outline-none focus:border-emerald-600 cursor-pointer"
            }
          >
            <option value="">Tất cả vai trò</option>
            <option value="student">Sinh viên</option>
            <option value="ta">Trợ giảng</option>
            <option value="admin">Quản trị viên</option>
          </select>

          <select
            aria-label="Lọc theo trạng thái"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "" | UserLockStatusFilter);
              setPage(1);
            }}
            style={{ width: "auto" }}
            className={
              "!w-auto px-3 py-2 text-xs bg-white border border-slate-200 rounded-md " +
              "text-slate-700 focus:outline-none focus:border-emerald-600 cursor-pointer"
            }
          >
            <option value="">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="locked">Đã khóa</option>
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className={
                "px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 " +
                "bg-slate-100 hover:bg-slate-200 rounded-md transition-colors " +
                "cursor-pointer whitespace-nowrap"
              }
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      </div>

      <ReadState
        loading={loading}
        error={error}
        retry={() => void usersQuery.refetch()}
      />

      {!loading && !error && (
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
                    Mã số
                  </th>
                  <th scope="col" className="px-5 py-3.5 whitespace-nowrap">
                    Họ và tên
                  </th>
                  <th scope="col" className="px-5 py-3.5 whitespace-nowrap">
                    Email
                  </th>
                  <th scope="col" className="px-5 py-3.5 whitespace-nowrap">
                    Vai trò
                  </th>
                  <th scope="col" className="px-5 py-3.5 whitespace-nowrap">
                    Số lớp
                  </th>
                  <th scope="col" className="px-5 py-3.5 whitespace-nowrap">
                    Trạng thái
                  </th>
                  <th scope="col" className="px-5 py-3.5 whitespace-nowrap">
                    Ngày tạo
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
                {items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-5 py-10 text-center text-sm text-slate-500"
                    >
                      Không tìm thấy tài khoản nào phù hợp với điều kiện lọc.
                    </td>
                  </tr>
                ) : (
                  items.map((user) => {
                    const isSelf = user.userId === actorId;
                    const isRowBusy = pendingUserId === user.userId;
                    return (
                      <tr
                        key={user.userId}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="px-5 py-3.5 whitespace-nowrap font-mono text-xs text-slate-600">
                          {user.userCode || "—"}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap font-medium text-slate-900">
                          {user.fullName || "—"}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-700">
                              {user.email}
                            </span>
                            {isSelf && (
                              <span
                                className={
                                  "inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold " +
                                  "bg-slate-100 text-slate-600 border border-slate-200"
                                }
                              >
                                Bạn
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span
                            className={
                              "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs " +
                              `font-semibold border ${roleBadgeClass[user.role]}`
                            }
                          >
                            {roleLabel[user.role]}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap font-mono text-xs text-slate-600">
                          {user.classCount}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {user.isLocked ? (
                            <span
                              title={
                                user.lockedAt
                                  ? `Khóa lúc ${dateTime(user.lockedAt)}`
                                  : undefined
                              }
                              className={
                                "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs " +
                                "font-semibold bg-rose-50 text-rose-700 border border-rose-200"
                              }
                            >
                              <Lock className="w-3 h-3" />
                              Đã khóa
                            </span>
                          ) : (
                            <span
                              className={
                                "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs " +
                                "font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
                              }
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Hoạt động
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap text-xs text-slate-500 font-mono">
                          {dateTime(user.createdAt)}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap text-right">
                          {isSelf ? (
                            <span className="text-xs text-slate-400">
                              Không khả dụng
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={isRowBusy || lockMutation.isPending}
                              onClick={() => void handleToggleLock(user)}
                              className={
                                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs " +
                                "font-semibold border transition-colors cursor-pointer disabled:opacity-50 " +
                                "disabled:cursor-not-allowed " +
                                `${
                                  user.isLocked
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                    : "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                                }`
                              }
                            >
                              {user.isLocked ? (
                                <>
                                  <Unlock className="w-3.5 h-3.5" />
                                  <span>
                                    {isRowBusy ? "Đang mở…" : "Mở khóa"}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Lock className="w-3.5 h-3.5" />
                                  <span>
                                    {isRowBusy ? "Đang khóa…" : "Khóa"}
                                  </span>
                                </>
                              )}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {pagination && (
            <div
              className={
                "px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap " +
                "items-center justify-between gap-3 text-xs text-slate-600"
              }
            >
              <span>
                Trang <strong>{pagination.page}</strong> /{" "}
                <strong>{pagination.totalPages}</strong> (Tổng{" "}
                <strong>{pagination.total}</strong> tài khoản)
              </span>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Số tài khoản mỗi trang"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  style={{ width: "auto" }}
                  className={
                    "!w-auto px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md " +
                    "text-slate-700 focus:outline-none focus:border-emerald-600 cursor-pointer"
                  }
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size} / trang
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={pagination.page <= 1 || usersQuery.isFetching}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className={
                    "inline-flex items-center gap-1 px-3 py-1.5 rounded-md border " +
                    "border-slate-200 bg-white hover:bg-slate-50 font-medium " +
                    "disabled:opacity-40 disabled:cursor-not-allowed transition-colors " +
                    "cursor-pointer"
                  }
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Trước</span>
                </button>
                <button
                  type="button"
                  disabled={
                    pagination.nextPage === null || usersQuery.isFetching
                  }
                  onClick={() =>
                    setPage((p) =>
                      pagination.nextPage ? pagination.nextPage : p,
                    )
                  }
                  className={
                    "inline-flex items-center gap-1 px-3 py-1.5 rounded-md border " +
                    "border-slate-200 bg-white hover:bg-slate-50 font-medium " +
                    "disabled:opacity-40 disabled:cursor-not-allowed transition-colors " +
                    "cursor-pointer"
                  }
                >
                  <span>Sau</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
