import { useMemo, useState, type FormEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { ApiError } from "../../services";
import {
  useInfiniteClassStudents,
  useMutationAddClassStudent,
} from "../../hooks";
import {
  apiErrorMessage,
  MoreButton,
  ReadState,
  dateTime,
} from "../catalog/CatalogUi";
import "./students.css";

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

export function ClassStudents({
  classId,
  token,
  onMembershipChange,
}: {
  classId: string;
  token: string;
  onMembershipChange: () => void;
}) {
  const studentsQuery = useInfiniteClassStudents(classId, token);
  const addMutation = useMutationAddClassStudent(classId);

  const rawItems = useMemo(
    () => studentsQuery.data?.pages.flatMap((p) => p.items) ?? [],
    [studentsQuery.data],
  );
  const lastPage =
    studentsQuery.data?.pages[studentsQuery.data.pages.length - 1];
  const next = lastPage?.nextCursor ?? null;
  const listLoading =
    studentsQuery.isLoading || studentsQuery.isFetchingNextPage;
  const listErrorStatus =
    studentsQuery.error instanceof ApiError ? studentsQuery.error.status : null;
  const listError = studentsQuery.isError
    ? apiErrorMessage(studentsQuery.error)
    : "";
  const items =
    listErrorStatus === 403 || listErrorStatus === 404 ? [] : rawItems;

  const [email, setEmail] = useState("");
  const [search, setSearch] = useState("");
  const [pageSize, setPageSize] = useState<number>(10);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [denied, setDenied] = useState(false);

  const canManage =
    !denied && listErrorStatus !== 403 && listErrorStatus !== 404;

  const filteredStudents = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return items;
    return items.filter((student) =>
      student.email.toLowerCase().includes(query),
    );
  }, [items, search]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const pagedStudents = filteredStudents.slice(
    startIndex,
    startIndex + pageSize,
  );

  const busy = addMutation.isPending;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canManage || listLoading) return;
    setError("");
    setSuccess("");
    try {
      const result = await addMutation.mutateAsync(email.trim());
      setSuccess(
        result.added
          ? `Đã thêm ${result.student.email} vào lớp.`
          : `${result.student.email} đã có trong lớp. Không thêm trùng.`,
      );
      setEmail("");
      setPage(1);
      onMembershipChange();
    } catch (failure: unknown) {
      if (failure instanceof ApiError) {
        if (failure.status === 401) {
          return;
        }
        if (failure.status === 403) {
          setDenied(true);
          setError("Bạn không còn quyền quản lý sinh viên của lớp này.");
          return;
        }
        setError(
          failure.status === 404
            ? "Không tìm thấy tài khoản sinh viên hoặc lớp. Hãy kiểm tra email tài khoản sinh viên đã tồn tại."
            : failure.status === 400
              ? "Email không hợp lệ. Vui lòng kiểm tra lại."
              : "Chưa xác nhận được kết quả thêm sinh viên. Hãy kiểm tra danh sách trước khi thử lại.",
        );
      } else {
        setError(
          "Chưa xác nhận được kết quả thêm sinh viên. Hãy kiểm tra kết nối và danh sách trước khi thử lại.",
        );
      }
      void studentsQuery.refetch();
    }
  }

  return (
    <section
      className="bg-white rounded-lg border border-slate-200 shadow-xs p-6 class-students space-y-5"
      aria-label="Danh sách sinh viên"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 m-0">
            <Users className="w-5 h-5 text-emerald-600" />
            <span>Danh sách sinh viên</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1 mb-0">
            Thêm tài khoản sinh viên đã tồn tại bằng email. Sinh viên trong lớp
            được xem và nộp các lab đã mở của lớp.
          </p>
        </div>
        {!!items.length && (
          <span
            className={
              "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold " +
              "bg-emerald-50 text-emerald-700 border border-emerald-200"
            }
          >
            {items.length} sinh viên
          </span>
        )}
      </div>

      <ReadState
        loading={listLoading}
        error={listError}
        retry={() => void studentsQuery.refetch()}
      />

      {canManage ? (
        <>
          <form onSubmit={submit} className="class-student-form">
            <div className="form-group">
              <label htmlFor="class-student-email">Email sinh viên</label>
              <input
                id="class-student-email"
                type="email"
                autoComplete="off"
                placeholder="student@example.test"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={254}
                required
                disabled={busy}
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary inline-flex items-center gap-1.5"
              disabled={busy || listLoading || !email.trim()}
            >
              <UserPlus className="w-4 h-4" />
              <span>{busy ? "Đang thêm…" : "Thêm sinh viên"}</span>
            </button>
          </form>

          {success && (
            <p className="class-student-success text-sm" role="status">
              {success}
            </p>
          )}

          {!listLoading && !listError && !items.length && (
            <div
              className={
                "rounded-lg border border-dashed border-slate-200 bg-slate-50/70 py-8 " +
                "text-center text-sm text-slate-500"
              }
            >
              Lớp chưa có sinh viên.
            </div>
          )}

          {!!items.length && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search
                    className={
                      "w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 " +
                      "-translate-y-1/2 pointer-events-none"
                    }
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Lọc theo email sinh viên…"
                    aria-label="Lọc theo email sinh viên"
                    style={{ paddingLeft: "34px" }}
                    className={
                      "w-full pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md " +
                      "focus:bg-white focus:outline-none focus:border-emerald-600 " +
                      "transition-colors"
                    }
                  />
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>Hiển thị</span>
                  <select
                    aria-label="Số sinh viên mỗi trang"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className={
                      "px-2 py-1 text-xs bg-white border border-slate-200 rounded-md " +
                      "text-slate-700 focus:outline-none focus:border-emerald-600"
                    }
                  >
                    {PAGE_SIZE_OPTIONS.map((size) => (
                      <option key={size} value={size}>
                        {size} / trang
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="class-roster-table w-full text-left text-sm text-slate-700">
                    <caption className="sr-only">Sinh viên trong lớp</caption>
                    <thead
                      className={
                        "bg-slate-50/80 text-xs text-slate-500 font-semibold uppercase " +
                        "tracking-wider border-b border-slate-200"
                      }
                    >
                      <tr>
                        <th scope="col" className="px-4 py-3 w-16">
                          STT
                        </th>
                        <th scope="col" className="px-4 py-3 whitespace-nowrap">
                          Mã SV
                        </th>
                        <th scope="col" className="px-4 py-3 whitespace-nowrap">
                          Họ và tên
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Email sinh viên
                        </th>
                        <th scope="col" className="px-4 py-3 whitespace-nowrap">
                          Ngày vào lớp
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pagedStudents.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-4 py-8 text-center text-xs text-slate-500"
                          >
                            Không tìm thấy sinh viên nào khớp với "{search}".
                          </td>
                        </tr>
                      ) : (
                        pagedStudents.map((student, index) => (
                          <tr
                            key={student.userId}
                            className="hover:bg-slate-50/80 transition-colors"
                          >
                            <td className="px-4 py-3 text-xs font-mono text-slate-400">
                              {startIndex + index + 1}
                            </td>
                            <td className="px-4 py-3 text-xs font-mono text-slate-600 whitespace-nowrap">
                              {student.userCode || "—"}
                            </td>
                            <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                              {student.fullName || "—"}
                            </td>
                            <td className="px-4 py-3 text-slate-700 break-all">
                              {student.email}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                              {dateTime(student.joinedAt)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {(filteredStudents.length > pageSize || next) && (
                  <div
                    className={
                      "flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50/60 " +
                      "border-t border-slate-200 text-xs text-slate-600"
                    }
                  >
                    <span>
                      Hiển thị{" "}
                      <strong>
                        {filteredStudents.length === 0 ? 0 : startIndex + 1}
                      </strong>
                      –
                      <strong>
                        {Math.min(
                          startIndex + pageSize,
                          filteredStudents.length,
                        )}
                      </strong>{" "}
                      / <strong>{filteredStudents.length}</strong> sinh viên
                    </span>

                    <div className="flex items-center gap-1.5">
                      {totalPages > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            disabled={currentPage <= 1}
                            className={
                              "inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 " +
                              "bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 " +
                              "disabled:cursor-not-allowed cursor-pointer transition-colors"
                            }
                            aria-label="Trang trước"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                            <span>Trước</span>
                          </button>
                          <span className="px-2 font-medium text-slate-700">
                            Trang {currentPage} / {totalPages}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setPage((p) => Math.min(totalPages, p + 1))
                            }
                            disabled={currentPage >= totalPages}
                            className={
                              "inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 " +
                              "bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 " +
                              "disabled:cursor-not-allowed cursor-pointer transition-colors"
                            }
                            aria-label="Trang sau"
                          >
                            <span>Sau</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <MoreButton
                        next={next}
                        loading={listLoading}
                        error={listError}
                        loadMore={() => void studentsQuery.fetchNextPage()}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-slate-500">
          Bạn không còn quyền xem danh sách sinh viên của lớp này.
        </p>
      )}

      {error && (
        <p className="catalog-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
