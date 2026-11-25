import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  Eye,
  Filter,
  History,
  Lock,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { ApiError, requestJson } from "../../../lib/api-client";
import type { CatalogPage, LabSummary } from "../../catalog/types";
import { dateTime } from "../../catalog/CatalogUi";
import { getSubmission, listSubmissions } from "../api";
import { watchSubmission } from "../submission.polling";
import { SubmissionResult } from "../SubmissionResult";
import type { SubmissionHistoryItem, SubmissionReceipt } from "../types";

const statusMeta: Record<
  SubmissionHistoryItem["status"],
  { label: string; badgeClass: string }
> = {
  queued: {
    label: "Đang chờ chấm",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
  running: {
    label: "Đang chấm Sandbox",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
  },
  completed: {
    label: "Hoàn tất",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  failed: {
    label: "Xử lý thất bại",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

const verdictBadgeClass: Record<
  NonNullable<SubmissionHistoryItem["verdict"]>,
  string
> = {
  AC: "bg-emerald-600 text-white",
  WA: "bg-rose-600 text-white",
  TLE: "bg-amber-600 text-white",
  MLE: "bg-purple-600 text-white",
  RE: "bg-orange-600 text-white",
  CE: "bg-slate-600 text-white",
};

export function SubmissionHistoryPage() {
  const { session } = useAuth();
  const location = useLocation();

  if (!session) {
    return (
      <section className="form-card">
        <h1>Đăng nhập để xem lịch sử bài nộp</h1>
        <p>Chỉ tài khoản sinh viên mới có thể xem lịch sử các lần nộp C++.</p>
        <Link
          className="btn btn-primary"
          to="/login"
          state={{ returnTo: location.pathname + location.search }}
        >
          Đăng nhập
        </Link>
      </section>
    );
  }

  if (session.user.role !== "student") {
    return (
      <section className="form-card">
        <h1>Không gian dành cho sinh viên</h1>
        <p>
          Tài khoản hiện tại không phải sinh viên. TA và quản trị viên vui lòng
          dùng mục Hàng chờ duyệt hoặc Lớp học.
        </p>
      </section>
    );
  }

  return <StudentHistoryView key={session.token} token={session.token} />;
}

function StudentHistoryView({ token }: { token: string }) {
  const auth = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialLabId = searchParams.get("labId") ?? "";

  const [labFilter, setLabFilter] = useState(initialLabId);
  const [labs, setLabs] = useState<LabSummary[]>([]);
  const [labsLoading, setLabsLoading] = useState(true);

  const [items, setItems] = useState<SubmissionHistoryItem[]>([]);
  const [cursorStack, setCursorStack] = useState<(string | undefined)[]>([
    undefined,
  ]);
  const [pageIndex, setPageIndex] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadEpoch, setReloadEpoch] = useState(0);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] =
    useState<SubmissionHistoryItem | null>(null);
  const [detail, setDetail] = useState<SubmissionReceipt | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detailRefreshEpoch, setDetailRefreshEpoch] = useState(0);
  const detailRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLabsLoading(true);
    void requestJson<CatalogPage<LabSummary>>("/labs", {
      token,
      signal: controller.signal,
    })
      .then((page) => {
        if (!controller.signal.aborted) {
          setLabs(page.items);
          setLabsLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) auth.clear();
        setLabsLoading(false);
      });
    return () => controller.abort();
  }, [token]);

  const activeCursor = cursorStack[pageIndex];

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void listSubmissions(
      { labId: labFilter || undefined, after: activeCursor },
      token,
      controller.signal,
    )
      .then((page) => {
        if (controller.signal.aborted) return;
        setItems(page.items);
        setNextCursor(page.nextCursor);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) {
          auth.clear();
          return;
        }
        setError(
          err instanceof ApiError
            ? err.status === 404
              ? "Không tìm thấy bài lab hoặc bạn không còn quyền xem lớp này."
              : err.message
            : "Không tải được lịch sử bài nộp. Hãy kiểm tra kết nối và thử lại.",
        );
        setItems([]);
        setNextCursor(null);
        setLoading(false);
      });
    return () => controller.abort();
  }, [token, labFilter, activeCursor, reloadEpoch]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setDetailError("");
      setDetailLoading(false);
      return;
    }

    const controller = new AbortController();
    let stopWatch: (() => void) | undefined;
    setDetailLoading(true);
    setDetailError("");

    const syncRow = (receipt: SubmissionReceipt) => {
      setDetail(receipt);
      setItems((prev) =>
        prev.map((row) =>
          row.submissionId === receipt.submissionId
            ? {
                ...row,
                status: receipt.status,
                verdict:
                  receipt.status === "completed"
                    ? receipt.result?.verdict
                    : undefined,
              }
            : row,
        ),
      );
      setSelectedItem((prev) =>
        prev && prev.submissionId === receipt.submissionId
          ? {
              ...prev,
              status: receipt.status,
              verdict:
                receipt.status === "completed"
                  ? receipt.result?.verdict
                  : undefined,
            }
          : prev,
      );
    };

    void getSubmission(selectedId, token, controller.signal)
      .then((receipt) => {
        if (controller.signal.aborted) return;
        setDetailLoading(false);
        syncRow(receipt);
        if (receipt.status === "queued" || receipt.status === "running") {
          stopWatch = watchSubmission({
            initial: receipt,
            load: (id, signal) => getSubmission(id, token, signal),
            onUpdate: (updated) => {
              if (!controller.signal.aborted) syncRow(updated);
            },
            onError: (pollErr) => {
              if (controller.signal.aborted) return;
              if (pollErr instanceof ApiError && pollErr.status === 401) {
                auth.clear();
                return;
              }
              setDetailError(
                pollErr instanceof ApiError
                  ? pollErr.message
                  : "Mất kết nối khi tự cập nhật trạng thái. Hãy bấm Làm mới để kiểm tra lại.",
              );
            },
          });
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) {
          auth.clear();
          return;
        }
        setDetailLoading(false);
        setDetailError(
          err instanceof ApiError
            ? err.message
            : "Không tải được chi tiết bài nộp.",
        );
      });

    return () => {
      controller.abort();
      stopWatch?.();
    };
  }, [selectedId, token, detailRefreshEpoch]);

  function handleLabFilterChange(nextLabId: string) {
    setLabFilter(nextLabId);
    setCursorStack([undefined]);
    setPageIndex(0);
    setSelectedId(null);
    setSelectedItem(null);
    if (nextLabId) {
      setSearchParams({ labId: nextLabId });
    } else {
      setSearchParams({});
    }
  }

  function handleSelectSubmission(item: SubmissionHistoryItem) {
    setSelectedId(item.submissionId);
    setSelectedItem(item);
    setDetailRefreshEpoch((e) => e + 1);
    setTimeout(() => {
      detailRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }, 50);
  }

  function goNextPage() {
    if (!nextCursor) return;
    setCursorStack((prev) => {
      const next = prev.slice(0, pageIndex + 1);
      next.push(nextCursor);
      return next;
    });
    setPageIndex((p) => p + 1);
  }

  function goPrevPage() {
    if (pageIndex === 0) return;
    setPageIndex((p) => Math.max(0, p - 1));
  }

  return (
    <div className="space-y-6">
      <header className="page-header flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">SINH VIÊN · THEO DÕI BÀI LÀM</span>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5 m-0">
            <History className="w-6 h-6 text-emerald-600" />
            <span>Lịch sử bài nộp</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1 mb-0">
            Xem lại mọi lần nộp C++17, verdict từng test và bài đang được tính
            cho từng bài lab.
          </p>
        </div>

        <Link
          to={
            labFilter
              ? `/submissions?labId=${encodeURIComponent(labFilter)}`
              : "/submissions"
          }
          className="btn btn-primary btn-sm inline-flex items-center gap-1.5"
        >
          <Code2 className="w-4 h-4" />
          <span>Nộp bài mới</span>
        </Link>
      </header>

      <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg px-4 py-3 text-xs text-emerald-900 flex flex-wrap items-center gap-2">
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>
          <strong>Quy tắc tính bài (FAQ-02 / FAQ-03):</strong> Trước hạn, lần
          nộp hợp lệ mới nhất theo giờ server nhận bài là{" "}
          <strong>tạm tính</strong>. Khi hết hạn, hệ thống <strong>chốt</strong>{" "}
          lần nộp hợp lệ cuối cùng trước hạn bất kể verdict. Kết quả soát ràng
          buộc chỉ hiện sau khi TA công bố điểm.
        </span>
      </div>

      {/* Filter bar */}
      <div className="bg-white rounded-lg border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-[220px]">
          <label
            htmlFor="history-lab-filter"
            className="text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span>Lọc theo bài lab:</span>
          </label>
          <select
            id="history-lab-filter"
            value={labFilter}
            onChange={(e) => handleLabFilterChange(e.target.value)}
            disabled={labsLoading}
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:bg-white focus:outline-none focus:border-emerald-600 min-w-[220px] max-w-full"
          >
            <option value="">Tất cả bài lab của tôi</option>
            {labs.map((lab) => (
              <option key={lab.labId} value={lab.labId}>
                {lab.title} ({lab.className})
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setReloadEpoch((e) => e + 1)}
          disabled={loading}
          className="btn btn-outline btn-sm inline-flex items-center gap-1.5"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
          />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Error state */}
      {error && (
        <div
          className="bg-rose-50 border border-rose-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3 text-rose-800 text-sm"
          role="alert"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setReloadEpoch((e) => e + 1)}
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Main layout: list + detail panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden">
          {loading ? (
            <div
              className="py-14 px-6 text-center text-sm text-slate-500 flex flex-col items-center gap-2"
              role="status"
            >
              <RotateCcw className="w-5 h-5 animate-spin text-emerald-600" />
              <span>Đang tải lịch sử bài nộp…</span>
            </div>
          ) : items.length === 0 && !error ? (
            <div className="py-14 px-6 text-center text-slate-500">
              <History className="w-10 h-10 text-slate-300 mx-auto mb-2.5" />
              <p className="text-sm font-semibold text-slate-800 m-0">
                {labFilter
                  ? "Chưa có lần nộp nào cho bài lab này"
                  : "Bạn chưa có lần nộp bài nào"}
              </p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Hãy chọn bài lab đang mở để nộp mã nguồn C++17 của bạn.
              </p>
              <Link
                to={
                  labFilter
                    ? `/submissions?labId=${encodeURIComponent(labFilter)}`
                    : "/labs"
                }
                className="btn btn-primary btn-sm"
              >
                {labFilter ? "Nộp bài cho lab này" : "Xem danh sách bài lab"}
              </Link>
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-700">
                  <thead className="bg-slate-50/80 text-xs text-slate-500 font-semibold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th scope="col" className="px-4 py-3">
                        Bài lab & Lớp
                      </th>
                      <th scope="col" className="px-4 py-3 whitespace-nowrap">
                        Server nhận
                      </th>
                      <th scope="col" className="px-4 py-3 whitespace-nowrap">
                        Trạng thái / Verdict
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3 text-right whitespace-nowrap"
                      >
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item) => {
                      const active = selectedId === item.submissionId;
                      const st = statusMeta[item.status];
                      return (
                        <tr
                          key={item.submissionId}
                          className={`transition-colors ${
                            active ? "bg-emerald-50/70" : "hover:bg-slate-50/80"
                          }`}
                        >
                          <td className="px-4 py-3.5 align-top">
                            <div className="font-semibold text-slate-900 leading-snug">
                              <Link
                                to={`/labs/${encodeURIComponent(item.labId)}`}
                                className="hover:text-emerald-700"
                              >
                                {item.labTitle}
                              </Link>
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {item.className}
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {item.countedState === "provisional" && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                  <Clock className="w-3 h-3" />
                                  Tạm tính (bài mới nhất)
                                </span>
                              )}
                              {item.countedState === "final" && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  <Lock className="w-3 h-3" />
                                  Đã chốt (bài được tính)
                                </span>
                              )}
                              {!item.isCounted && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-500">
                                  Bản nộp cũ
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap align-top">
                            {dateTime(item.submittedAt)}
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <div className="flex flex-col items-start gap-1.5">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${st.badgeClass}`}
                              >
                                {st.label}
                              </span>
                              {item.status === "completed" && item.verdict && (
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold ${verdictBadgeClass[item.verdict]}`}
                                >
                                  {item.verdict}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap align-top">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleSelectSubmission(item)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold border cursor-pointer transition-colors ${
                                  active
                                    ? "bg-emerald-600 text-white border-emerald-600"
                                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                                }`}
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Xem</span>
                              </button>
                              {item.labAvailability === "open" && (
                                <Link
                                  to={`/submissions?labId=${encodeURIComponent(item.labId)}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors"
                                  title="Nộp lại bài cho lab này"
                                >
                                  <Code2 className="w-3.5 h-3.5" />
                                  <span>Nộp lại</span>
                                </Link>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile card list */}
              <div className="md:hidden divide-y divide-slate-100">
                {items.map((item) => {
                  const active = selectedId === item.submissionId;
                  const st = statusMeta[item.status];
                  return (
                    <div
                      key={item.submissionId}
                      className={`p-4 space-y-2.5 ${active ? "bg-emerald-50/60" : ""}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Link
                            to={`/labs/${encodeURIComponent(item.labId)}`}
                            className="font-semibold text-sm text-slate-900 hover:text-emerald-700"
                          >
                            {item.labTitle}
                          </Link>
                          <div className="text-xs text-slate-500">
                            {item.className}
                          </div>
                        </div>
                        {item.status === "completed" && item.verdict && (
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-bold shrink-0 ${verdictBadgeClass[item.verdict]}`}
                          >
                            {item.verdict}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${st.badgeClass}`}
                        >
                          {st.label}
                        </span>
                        {item.countedState === "provisional" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            <Clock className="w-3 h-3" />
                            Tạm tính
                          </span>
                        )}
                        {item.countedState === "final" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <Lock className="w-3 h-3" />
                            Đã chốt
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-slate-500">
                        Nhận lúc: {dateTime(item.submittedAt)}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleSelectSubmission(item)}
                          className="btn btn-outline btn-sm inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Xem chi tiết</span>
                        </button>
                        {item.labAvailability === "open" && (
                          <Link
                            to={`/submissions?labId=${encodeURIComponent(item.labId)}`}
                            className="btn btn-primary btn-sm inline-flex items-center gap-1"
                          >
                            <Code2 className="w-3.5 h-3.5" />
                            <span>Nộp lại</span>
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              {(pageIndex > 0 || nextCursor) && (
                <div className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-50/70 border-t border-slate-200 text-xs text-slate-600">
                  <span>Trang {pageIndex + 1}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={goPrevPage}
                      disabled={pageIndex === 0 || loading}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Trang trước</span>
                    </button>
                    <button
                      type="button"
                      onClick={goNextPage}
                      disabled={!nextCursor || loading}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <span>Trang sau</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Detail panel */}
        <aside
          ref={detailRef}
          className="xl:col-span-5 bg-white rounded-lg border border-slate-200 shadow-xs p-5 space-y-4"
          aria-label="Chi tiết lần nộp"
        >
          {!selectedId ? (
            <div className="py-10 text-center text-slate-500">
              <Eye className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800 m-0">
                Chọn một lần nộp để xem chi tiết
              </p>
              <p className="text-xs text-slate-500 mt-1 mb-0">
                Verdict tổng và verdict từng test sẽ hiển thị tại đây. Không lộ
                input/output test ẩn.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Chi tiết lần nộp
                  </span>
                  <h2 className="text-base font-bold text-slate-900 m-0">
                    {selectedItem?.labTitle ?? detail?.labId ?? "Bài nộp"}
                  </h2>
                  {selectedItem && (
                    <p className="text-xs text-slate-500 mt-0.5 mb-0">
                      {selectedItem.className} · Nhận lúc{" "}
                      {dateTime(selectedItem.submittedAt)}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDetailRefreshEpoch((e) => e + 1)}
                  disabled={detailLoading}
                  className="btn btn-outline btn-sm inline-flex items-center gap-1"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${detailLoading ? "animate-spin" : ""}`}
                  />
                  <span>Cập nhật</span>
                </button>
              </div>

              {detailLoading && !detail && (
                <div
                  className="py-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2"
                  role="status"
                >
                  <RotateCcw className="w-5 h-5 animate-spin text-emerald-600" />
                  <span>Đang tải kết quả lần nộp…</span>
                </div>
              )}

              {detailError && (
                <div
                  className="bg-rose-50 border border-rose-200 rounded-md p-3 text-xs text-rose-800 flex items-center justify-between gap-2"
                  role="alert"
                >
                  <span>{detailError}</span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setDetailRefreshEpoch((e) => e + 1)}
                  >
                    Thử lại
                  </button>
                </div>
              )}

              {detail && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded font-semibold border ${statusMeta[detail.status].badgeClass}`}
                    >
                      {statusMeta[detail.status].label}
                    </span>
                    {(detail.status === "queued" ||
                      detail.status === "running") && (
                      <span className="text-slate-500 inline-flex items-center gap-1">
                        <RotateCcw className="w-3 h-3 animate-spin text-emerald-600" />
                        Đang tự động cập nhật…
                      </span>
                    )}
                  </div>

                  {detail.status === "failed" && (
                    <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md p-3 m-0">
                      Hệ thống gặp sự cố khi chấm lần nộp này. Nếu lab vẫn đang
                      mở, bạn có thể nộp lại bài mới.
                    </p>
                  )}

                  {detail.status === "completed" && detail.result && (
                    <SubmissionResult result={detail.result} />
                  )}

                  {selectedItem && (
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                      <Link
                        to={`/labs/${encodeURIComponent(selectedItem.labId)}`}
                        className="btn btn-outline btn-sm inline-flex items-center gap-1"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Xem đề lab</span>
                      </Link>
                      {selectedItem.labAvailability === "open" && (
                        <Link
                          to={`/submissions?labId=${encodeURIComponent(selectedItem.labId)}`}
                          className="btn btn-primary btn-sm inline-flex items-center gap-1"
                        >
                          <Code2 className="w-3.5 h-3.5" />
                          <span>Nộp lại bài</span>
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
