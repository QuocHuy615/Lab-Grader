import { useState, type FormEvent } from "react";
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  FileCode,
  Sparkles,
  X,
  RotateCcw,
  ArrowLeft,
  ChevronRight,
  Search,
  Layers,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Eye,
} from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { ApiError } from "../../../services";
import {
  useMutationPublishLab,
  useMutationSaveReview,
  useQueryLabs,
  useQueryReviewDetail,
  useQueryReviewQueue,
} from "../../../hooks";
import type { LabSummary } from "../../catalog/types";
import { LabAppealPanel } from "../../appeals/LabAppealPanel";
const verdictName = {
  pass: "Đạt",
  violation: "Vi phạm",
  unsure: "Cần kiểm tra",
};
const reasonName: Record<string, string> = {
  "model-off": "Model đang tắt",
  timeout: "Model hết thời gian chờ",
  "invalid-schema": "Đầu ra model sai schema",
  "evidence-mismatch": "Bằng chứng không khớp code",
  "provider-error": "Không nhận được kết quả từ nhà cung cấp",
  "report-unavailable": "Chưa có báo cáo hợp lệ cho ràng buộc hiện tại",
  "analysis-unavailable": "Không phân tích được cú pháp",
  "call-limit": "Lab đã đạt giới hạn số lần gọi",
  "privacy-blocked": "Dữ liệu có thông tin định danh",
  "preparation-failed": "Không chuẩn bị được code",
  "unsupported-ban": "Luật cấm chưa được hỗ trợ",
  "unresolved-call": "Chưa xác định được đích lời gọi",
  "banned-symbol": "Phát hiện thành phần bị cấm",
  "no-banned-symbol": "Không phát hiện thành phần bị cấm",
  "model-decision": "Đề xuất từ model",
  "model-unsure": "Model chưa đủ chắc chắn",
};
function message(error: unknown) {
  if (error instanceof ApiError && error.status === 409)
    return "Bài duyệt đã thay đổi. Tải lại trước khi quyết định.";
  if (error instanceof ApiError && error.status === 404)
    return "Không còn bài duyệt này. Sinh viên có thể đã nộp bài mới; hãy tải lại hàng chờ.";
  return error instanceof Error
    ? error.message
    : "Không thực hiện được yêu cầu.";
}

export function ReviewsPage() {
  const { session } = useAuth();
  const [params] = useSearchParams();
  const legacyLabId = params.get("labId")?.trim();
  if (!session)
    return (
      <section className="form-card">
        <h1>Hàng chờ duyệt</h1>
        <p>Đăng nhập bằng tài khoản TA để xem kết quả của lớp mình.</p>
        <Link to="/login">Đăng nhập</Link>
      </section>
    );
  if (session.user.role !== "ta")
    return (
      <section className="form-card">
        <h1>Hàng chờ duyệt</h1>
        <p>Chỉ TA được phân công mới có quyền duyệt ràng buộc.</p>
      </section>
    );
  if (legacyLabId) {
    return (
      <Navigate to={`/reviews/${encodeURIComponent(legacyLabId)}`} replace />
    );
  }
  return <ReviewLabListWorkspace key={session.token} token={session.token} />;
}

export function LabReviewQueuePage() {
  const { session } = useAuth();
  const { labId = "" } = useParams();

  if (!session)
    return (
      <section className="form-card">
        <h1>Hàng chờ duyệt</h1>
        <p>Đăng nhập bằng tài khoản TA để xem kết quả của lớp mình.</p>
        <Link to="/login">Đăng nhập</Link>
      </section>
    );
  if (session.user.role !== "ta")
    return (
      <section className="form-card">
        <h1>Hàng chờ duyệt</h1>
        <p>Chỉ TA được phân công mới có quyền duyệt ràng buộc.</p>
      </section>
    );

  return (
    <LabReviewQueueWorkspace
      key={`${session.token}:${labId}`}
      token={session.token}
      labId={labId}
    />
  );
}

export function ReviewDetailPage() {
  const { session } = useAuth();
  const { labId = "", reviewId = "" } = useParams();

  if (!session)
    return (
      <section className="form-card">
        <h1>Thẩm định bài nộp</h1>
        <p>Đăng nhập bằng tài khoản TA để xem kết quả của lớp mình.</p>
        <Link to="/login">Đăng nhập</Link>
      </section>
    );
  if (session.user.role !== "ta")
    return (
      <section className="form-card">
        <h1>Thẩm định bài nộp</h1>
        <p>Chỉ TA được phân công mới có quyền duyệt ràng buộc.</p>
      </section>
    );

  return (
    <section className="review-workspace space-y-4">
      <header className="mb-2">
        <p className="eyebrow">DÀNH CHO TRỢ GIẢNG / GIẢNG VIÊN</p>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Thẩm định mã nguồn
        </h1>
        <p className="text-slate-600 text-sm mt-1">
          Đối chiếu đề xuất tự động với code thực tế của sinh viên và quyết định
          khoản trừ trước khi công bố điểm.
        </p>
      </header>

      <div>
        <Link
          to={`/reviews/${encodeURIComponent(labId)}`}
          className={
            "inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 " +
            "hover:text-emerald-700 transition-colors bg-white px-3.5 py-2 rounded-lg " +
            "border border-slate-200 shadow-xs"
          }
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại danh sách bài nộp của lab</span>
        </Link>
      </div>

      <ReviewEditor
        key={`${labId}:${reviewId}`}
        labId={labId}
        reviewId={reviewId}
        token={session.token}
        onSaved={() => {}}
      />
    </section>
  );
}

function ReviewLabListWorkspace({ token }: { token: string }) {
  const navigate = useNavigate();
  const [lab, setLab] = useState("");
  const [labSearch, setLabSearch] = useState("");

  const labsQuery = useQueryLabs(token);
  const labList: LabSummary[] = labsQuery.data?.items ?? [];
  const loadingLabs = labsQuery.isLoading;
  const busy = labsQuery.isFetching;
  const error = labsQuery.isError ? message(labsQuery.error) : "";

  function openLab(targetId: string) {
    const trimmed = targetId.trim();
    if (!trimmed) return;
    navigate(`/reviews/${encodeURIComponent(trimmed)}`);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    openLab(lab);
  }

  const filteredLabs = labList.filter((item) => {
    const q = labSearch.toLowerCase().trim();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.labId.toLowerCase().includes(q) ||
      item.className.toLowerCase().includes(q)
    );
  });

  return (
    <section className="review-workspace">
      <header className="mb-2">
        <p className="eyebrow">DÀNH CHO TRỢ GIẢNG / GIẢNG VIÊN</p>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Hàng chờ duyệt kết quả
        </h1>
        <p className="text-slate-600 text-sm mt-1">
          Đối chiếu đề xuất tự động với code thực tế của sinh viên và quyết định
          khoản trừ trước khi công bố điểm.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="review-error p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs"
        >
          {error}
        </div>
      )}

      {/* VIEW 1: BẢNG DANH SÁCH CÁC BÀI LAB CẦN DUYỆT */}
      <div className="space-y-6">
        <div
          className={
            "flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white " +
            "p-6 rounded-lg border border-slate-200 shadow-xs"
          }
        >
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 m-0">
              <Layers className="w-5 h-5 text-emerald-600" />
              Danh sách bài Lab phụ trách
            </h2>
            <p className="text-xs text-slate-500 mt-1 mb-0">
              Chọn một bài lab trong bảng dưới đây để mở danh sách bài nộp và
              tiến hành thẩm định.
            </p>
          </div>
          <div className="w-full md:w-72 relative">
            <Search
              className={
                "w-4 h-4 text-slate-400 absolute left-3 top-1/2 " +
                "-translate-y-1/2 pointer-events-none"
              }
            />
            <input
              type="text"
              value={labSearch}
              onChange={(e) => setLabSearch(e.target.value)}
              placeholder="Tìm bài lab hoặc lớp..."
              style={{ paddingLeft: "36px" }}
              className={
                "w-full pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md " +
                "focus:bg-white focus:outline-none focus:border-emerald-600 " +
                "transition-colors"
              }
            />
          </div>
        </div>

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
                  <th scope="col" className="px-6 py-3.5 whitespace-nowrap">
                    Tiêu đề bài tập
                  </th>
                  <th scope="col" className="px-6 py-3.5 whitespace-nowrap">
                    Lớp học
                  </th>
                  <th scope="col" className="px-6 py-3.5 whitespace-nowrap">
                    Hạn nộp
                  </th>
                  <th scope="col" className="px-6 py-3.5 whitespace-nowrap">
                    Trạng thái
                  </th>
                  <th
                    scope="col"
                    className="px-6 py-3.5 text-right whitespace-nowrap"
                  >
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingLabs ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-6 py-12 text-center text-slate-500"
                    >
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RotateCcw className="w-5 h-5 animate-spin text-emerald-600" />
                        <span>Đang tải danh sách bài lab…</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredLabs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-6 py-12 text-center text-slate-500"
                    >
                      {labSearch
                        ? "Không tìm thấy bài lab nào phù hợp."
                        : "Chưa có bài lab nào được tạo trong các lớp bạn phụ trách."}
                    </td>
                  </tr>
                ) : (
                  filteredLabs.map((item) => (
                    <tr
                      key={item.labId}
                      onClick={() => openLab(item.labId)}
                      className="hover:bg-slate-50/90 cursor-pointer transition-colors group"
                    >
                      <td className="px-6 py-4">
                        <div
                          className={
                            "font-semibold text-slate-900 group-hover:text-emerald-700 " +
                            "transition-colors"
                          }
                        >
                          {item.title}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={
                            "inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium " +
                            "bg-slate-100 text-slate-700 whitespace-nowrap"
                          }
                        >
                          {item.className}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-xs text-slate-500 whitespace-nowrap">
                        {item.deadline
                          ? new Date(item.deadline).toLocaleString("vi-VN")
                          : "Không thời hạn"}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {item.availability === "open" ? (
                          <span
                            className={
                              "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-medium " +
                              "bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap"
                            }
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                            Đang mở
                          </span>
                        ) : item.availability === "closed" ? (
                          <span
                            className={
                              "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-medium " +
                              "bg-slate-100 text-slate-600 whitespace-nowrap"
                            }
                          >
                            Đã đóng
                          </span>
                        ) : (
                          <span
                            className={
                              "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-medium " +
                              "bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap"
                            }
                          >
                            Sắp mở
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openLab(item.labId);
                          }}
                          className={
                            "inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 " +
                            "rounded-md bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs " +
                            "transition-colors cursor-pointer whitespace-nowrap"
                          }
                        >
                          <span>Duyệt lab</span>
                          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Quick open by ID fallback */}
        <div
          className={
            "bg-white p-5 rounded-lg border border-slate-200 flex flex-col sm:flex-row " +
            "items-center justify-between gap-4"
          }
        >
          <span className="text-xs text-slate-500">
            Hoặc nhập trực tiếp mã định danh bài lab để mở nhanh hàng đợi:
          </span>
          <form
            onSubmit={submit}
            className="flex items-center gap-2 w-full sm:w-auto"
          >
            <input
              value={lab}
              onChange={(e) => setLab(e.target.value)}
              placeholder="lab-..."
              required
              className={
                "px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md w-full " +
                "sm:w-48 focus:bg-white focus:outline-none focus:border-emerald-600 " +
                "font-mono"
              }
            />
            <button
              type="submit"
              disabled={busy || !lab.trim()}
              className={
                "px-3.5 py-1.5 text-xs font-semibold rounded-md bg-slate-800 text-white " +
                "hover:bg-slate-900 transition-colors whitespace-nowrap cursor-pointer"
              }
            >
              Mở lab
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}

function LabReviewQueueWorkspace({
  token,
  labId,
}: {
  token: string;
  labId: string;
}) {
  const navigate = useNavigate();
  const activeLab = labId;
  const [page, setPage] = useState(1);
  const [all, setAll] = useState(false);
  const [submissionSearch, setSubmissionSearch] = useState("");
  const [publishFeedback, setPublishFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const labsQuery = useQueryLabs(token);
  const labList: LabSummary[] = labsQuery.data?.items ?? [];
  const publishMutation = useMutationPublishLab();

  const queueQuery = useQueryReviewQueue(
    activeLab,
    page,
    all,
    token,
    Boolean(activeLab),
  );
  const queue = queueQuery.data ?? null;
  const busy = queueQuery.isFetching;
  const error = queueQuery.isError ? message(queueQuery.error) : "";

  function load(
    _target: string,
    nextPage = 1,
    showAll = all,
    _clearSelection = true,
  ) {
    void _target;
    void _clearSelection;
    setPage(nextPage);
    setAll(showAll);
    if (nextPage === page && showAll === all) {
      void queueQuery.refetch();
    }
  }

  function selectReview(reviewId: string) {
    navigate(
      `/reviews/${encodeURIComponent(activeLab)}/${encodeURIComponent(reviewId)}`,
    );
  }

  const currentLab = labList.find((item) => item.labId === activeLab);

  const filteredItems = (queue?.items ?? []).filter((item) => {
    const q = submissionSearch.toLowerCase().trim();
    if (!q) return true;
    return (
      item.submissionId.toLowerCase().includes(q) ||
      (item.constraintId && item.constraintId.toLowerCase().includes(q)) ||
      (item.constraintText && item.constraintText.toLowerCase().includes(q))
    );
  });

  return (
    <section className="review-workspace">
      <header className="mb-2">
        <p className="eyebrow">DÀNH CHO TRỢ GIẢNG / GIẢNG VIÊN</p>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Hàng chờ duyệt kết quả
        </h1>
        <p className="text-slate-600 text-sm mt-1">
          Đối chiếu đề xuất tự động với code thực tế của sinh viên và quyết định
          khoản trừ trước khi công bố điểm.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="review-error p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs"
        >
          {error}
        </div>
      )}

      {/* VIEW 2: TRANG CHI TIẾT CỦA 1 LAB - DANH SÁCH CÁC BÀI NỘP DẠNG BẢNG CÓ PHÂN TRANG */}
      <div className="space-y-6">
        <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-xs">
          <Link
            to="/reviews"
            className={
              "inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 " +
              "hover:text-emerald-700 transition-colors mb-4 cursor-pointer bg-slate-50 " +
              "hover:bg-slate-100 px-3 py-1.5 rounded-md border border-slate-200"
            }
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại danh sách tất cả bài lab</span>
          </Link>

          <div
            className={
              "flex flex-col md:flex-row md:items-center justify-between " +
              "gap-4 border-b border-slate-100 pb-4"
            }
          >
            <div>
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span
                  className={
                    "font-mono text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 " +
                    "rounded border border-emerald-100"
                  }
                >
                  {activeLab}
                </span>
                {currentLab && (
                  <span className="text-xs text-slate-600 bg-slate-100 px-2 py-0.5 rounded font-medium">
                    {currentLab.className}
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold text-slate-900 m-0">
                {currentLab?.title ?? `Bài Lab: ${activeLab}`}
              </h2>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {currentLab?.publishedAt ? (
                <span
                  className={
                    "inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-emerald-50 border " +
                    "border-emerald-200 text-xs font-semibold text-emerald-700"
                  }
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    Đã công bố điểm (
                    {new Date(currentLab.publishedAt).toLocaleString("vi-VN")})
                  </span>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={busy || publishMutation.isPending}
                  onClick={async () => {
                    setPublishFeedback(null);
                    try {
                      const res = await publishMutation.mutateAsync(activeLab);
                      setPublishFeedback({
                        type: "success",
                        text: res.alreadyPublished
                          ? `Bài lab đã được công bố điểm trước đó (${res.gradedCount} sinh viên).`
                          : `Đã công bố điểm thành công cho ${res.gradedCount} sinh viên.`,
                      });
                    } catch (err) {
                      setPublishFeedback({
                        type: "error",
                        text: message(err),
                      });
                    }
                  }}
                  className={
                    "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-emerald-600 " +
                    "hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs " +
                    "transition-colors cursor-pointer disabled:opacity-50 " +
                    "disabled:cursor-not-allowed"
                  }
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {publishMutation.isPending
                      ? "Đang công bố…"
                      : "Công bố điểm"}
                  </span>
                </button>
              )}
            </div>
          </div>

          {publishFeedback && (
            <div
              role={publishFeedback.type === "error" ? "alert" : "status"}
              className={`mt-4 rounded-md border px-3.5 py-2.5 text-xs font-medium ${
                publishFeedback.type === "error"
                  ? "bg-rose-50 border-rose-200 text-rose-800"
                  : "bg-emerald-50 border-emerald-200 text-emerald-800"
              }`}
            >
              {publishFeedback.text}
            </div>
          )}

          {/* KPI Cards / Thẻ thống kê trực quan */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
            <div className="bg-slate-50/80 p-3.5 rounded-md border border-slate-200/80">
              <span className="text-xs text-slate-500 font-medium block">
                Tổng mục trong danh sách
              </span>
              <span className="text-xl font-bold text-slate-900 mt-0.5 block">
                {queue?.pagination.total ?? 0}
              </span>
            </div>
            <div className="bg-rose-50/60 p-3.5 rounded-md border border-rose-100">
              <span className="text-xs text-rose-700 font-medium block flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                Vi phạm phát hiện
              </span>
              <span className="text-xl font-bold text-rose-700 mt-0.5 block">
                {queue?.items.filter((i) => i.verdict === "violation").length ??
                  0}
              </span>
            </div>
            <div className="bg-amber-50/60 p-3.5 rounded-md border border-amber-100">
              <span className="text-xs text-amber-700 font-medium block flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Chưa chắc chắn / Model
              </span>
              <span className="text-xl font-bold text-amber-700 mt-0.5 block">
                {queue?.items.filter((i) => i.verdict === "unsure").length ?? 0}
              </span>
            </div>
            <div className="bg-emerald-50/60 p-3.5 rounded-md border border-emerald-100">
              <span className="text-xs text-emerald-700 font-medium block flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Đạt (Mẫu kiểm tra)
              </span>
              <span className="text-xl font-bold text-emerald-700 mt-0.5 block">
                {queue?.items.filter(
                  (i) => i.verdict === "pass" || i.sampledPass,
                ).length ?? 0}
              </span>
            </div>
          </div>
        </div>

        {(currentLab?.publishedAt || publishFeedback?.type === "success") && (
          <LabAppealPanel labId={activeLab} token={token} />
        )}

        {/* Submissions & Constraints Table */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden">
          <div
            className={
              "p-4 border-b border-slate-200 flex flex-col lg:flex-row " +
              "lg:items-center justify-between gap-3"
            }
          >
            <div className="text-sm font-semibold text-slate-800">
              {all ? "Toàn bộ bài nộp" : "Danh sách bài nộp cần thẩm định"}
              <span className="ml-2 text-xs font-normal text-slate-500">
                (Hiển thị {queue?.items.length ?? 0} / Tổng số{" "}
                {queue?.pagination.total ?? 0})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto lg:justify-end">
              <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => void load(activeLab, 1, false, false)}
                  className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                    !all
                      ? "bg-white text-emerald-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Cần duyệt
                </button>
                <button
                  type="button"
                  onClick={() => void load(activeLab, 1, true, false)}
                  className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                    all
                      ? "bg-white text-emerald-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Tất cả bài nộp
                </button>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void load(activeLab, queue?.pagination.page ?? 1, all, false)
                }
                className={
                  "inline-flex items-center gap-1.5 px-3 py-2 rounded-md border " +
                  "border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium " +
                  "text-slate-700 transition-colors cursor-pointer"
                }
                title="Tải lại dữ liệu"
              >
                <RotateCcw
                  className={`w-3.5 h-3.5 text-slate-500 ${busy ? "animate-spin" : ""}`}
                />
                <span>Tải lại</span>
              </button>

              <div className="w-full sm:w-64 relative">
                <Search
                  className={
                    "w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 " +
                    "-translate-y-1/2 pointer-events-none"
                  }
                />
                <input
                  type="text"
                  value={submissionSearch}
                  onChange={(e) => setSubmissionSearch(e.target.value)}
                  placeholder="Lọc mã bài nộp, tiêu chí..."
                  style={{ paddingLeft: "32px" }}
                  className={
                    "w-full pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md " +
                    "focus:bg-white focus:outline-none focus:border-emerald-600 " +
                    "transition-colors"
                  }
                />
              </div>
            </div>
          </div>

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
                    Mã bài nộp
                  </th>
                  <th scope="col" className="px-5 py-3.5 whitespace-nowrap">
                    Thời gian nộp
                  </th>
                  <th scope="col" className="px-5 py-3.5 whitespace-nowrap">
                    Ràng buộc kiểm tra
                  </th>
                  <th scope="col" className="px-5 py-3.5 whitespace-nowrap">
                    Đề xuất hệ thống
                  </th>
                  <th scope="col" className="px-5 py-3.5 whitespace-nowrap">
                    Mức trừ
                  </th>
                  <th scope="col" className="px-5 py-3.5 whitespace-nowrap">
                    Trạng thái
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
                {busy && !queue ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-6 py-12 text-center text-slate-500"
                    >
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RotateCcw className="w-5 h-5 animate-spin text-emerald-600" />
                        <span>Đang tải danh sách bài nộp…</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-6 py-12 text-center text-slate-500"
                    >
                      {submissionSearch
                        ? "Không có bài nộp nào khớp với từ khóa tìm kiếm."
                        : all
                          ? "Chưa có ràng buộc nào trong bài lab này."
                          : "Tuyệt vời! Không còn bài nộp nào đang chờ duyệt trong lab này."}
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => {
                    const effectiveVerdict =
                      item.status === "completed" && item.decisionVerdict
                        ? item.decisionVerdict
                        : item.verdict;
                    return (
                      <tr
                        key={item.reviewId}
                        onClick={() => selectReview(item.reviewId)}
                        className="hover:bg-slate-50/90 cursor-pointer transition-colors group"
                      >
                        <td className="px-5 py-3.5 font-mono text-xs whitespace-nowrap">
                          <span
                            className={
                              "inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200/80 border " +
                              "border-slate-200 px-2.5 py-1 rounded text-slate-700 font-semibold " +
                              "transition-colors"
                            }
                            title={`Mã bài nộp: ${item.submissionId} (Chế độ chấm ẩn danh)`}
                          >
                            <span className="text-slate-400 font-normal">
                              #Bài
                            </span>
                            <span>…{item.submissionId.slice(-8)}</span>
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                          {new Date(item.submittedAt).toLocaleString("vi-VN")}
                        </td>
                        <td className="px-5 py-3.5">
                          <div
                            className={
                              "font-semibold text-slate-900 group-hover:text-emerald-700 " +
                              "transition-colors"
                            }
                          >
                            {item.constraintId ?? "Ràng buộc"}
                          </div>
                          <div className="text-xs text-slate-500 line-clamp-1 max-w-xs">
                            {item.constraintText ?? "Kiểm tra ràng buộc"}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {item.verdict === "violation" ? (
                            <span
                              className={
                                "inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-semibold " +
                                "bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap"
                              }
                            >
                              <AlertTriangle className="w-3 h-3" />
                              Vi phạm
                            </span>
                          ) : item.verdict === "pass" ? (
                            <span
                              className={
                                "inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-semibold " +
                                "bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap"
                              }
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Đạt
                            </span>
                          ) : (
                            <span
                              className={
                                "inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-semibold " +
                                "bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap"
                              }
                            >
                              <Clock className="w-3 h-3" />
                              Cần kiểm tra
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-xs whitespace-nowrap">
                          {effectiveVerdict === "violation" ? (
                            <span className="font-semibold text-rose-600">
                              -{item.deduction ?? 0} đ
                            </span>
                          ) : effectiveVerdict === "pass" ? (
                            <span className="font-medium text-slate-700">
                              0 đ
                              {item.deduction ? (
                                <span
                                  className="text-[11px] text-slate-400 font-normal ml-1.5"
                                  title={`Mức phạt quy định nếu vi phạm: -${item.deduction} đ`}
                                >
                                  (quy định: -{item.deduction}đ)
                                </span>
                              ) : null}
                            </span>
                          ) : (
                            <span className="font-medium text-amber-700">
                              0 đ
                              {item.deduction ? (
                                <span
                                  className="text-[11px] text-amber-600/80 font-normal ml-1.5"
                                  title={`Mức phạt nếu vi phạm: -${item.deduction} đ`}
                                >
                                  (nếu vi phạm: -{item.deduction}đ)
                                </span>
                              ) : null}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {item.status === "completed" ? (
                            <span
                              className={
                                "inline-flex items-center gap-1 text-xs font-medium text-emerald-700 " +
                                "bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100 " +
                                "whitespace-nowrap"
                              }
                            >
                              ✓ Đã duyệt
                            </span>
                          ) : item.sampledPass ? (
                            <span
                              className={
                                "inline-flex items-center gap-1 text-xs font-medium text-sky-700 bg-sky-50 " +
                                "px-2 py-0.5 rounded border border-sky-100 whitespace-nowrap"
                              }
                            >
                              🔍 Mẫu kiểm tra
                            </span>
                          ) : (
                            <span
                              className={
                                "inline-flex items-center gap-1 text-xs font-medium text-amber-700 " +
                                "bg-amber-50 px-2 py-0.5 rounded border border-amber-100 whitespace-nowrap"
                              }
                            >
                              ⏳ Chờ duyệt
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              selectReview(item.reviewId);
                            }}
                            className={
                              "inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 " +
                              "rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-600 " +
                              "hover:text-white transition-all cursor-pointer whitespace-nowrap"
                            }
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Thẩm định</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Phân trang (Pagination) */}
          {queue && queue.pagination && (
            <div
              className={
                "px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center " +
                "justify-between text-xs text-slate-600"
              }
            >
              <div>
                Trang <strong>{queue.pagination.page}</strong> (Tổng số{" "}
                <strong>{queue.pagination.total}</strong> mục)
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy || queue.pagination.page <= 1}
                  onClick={() =>
                    void load(activeLab, queue.pagination.page - 1, all, false)
                  }
                  className={
                    "px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 " +
                    "font-medium disabled:opacity-40 disabled:cursor-not-allowed " +
                    "transition-colors cursor-pointer"
                  }
                >
                  ← Trang trước
                </button>
                <button
                  type="button"
                  disabled={busy || queue.pagination.nextPage === null}
                  onClick={() =>
                    void load(activeLab, queue.pagination.nextPage!, all, false)
                  }
                  className={
                    "px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 " +
                    "font-medium disabled:opacity-40 disabled:cursor-not-allowed " +
                    "transition-colors cursor-pointer"
                  }
                >
                  Trang sau →
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function ReviewEditor({
  labId,
  reviewId,
  token,
  onSaved,
}: {
  labId: string;
  reviewId: string;
  token: string;
  onSaved: () => void;
}) {
  const detailQuery = useQueryReviewDetail(labId, reviewId, token);
  const saveMutation = useMutationSaveReview();
  const detail = detailQuery.data ?? null;

  const [verdict, setVerdict] = useState<"" | "pass" | "violation">("");
  const [selectedLines, setSelectedLines] = useState<number[]>([]);
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState("");
  const [saved, setSaved] = useState(false);

  const busy = detailQuery.isFetching || saveMutation.isPending;
  const error =
    localError || (detailQuery.isError ? message(detailQuery.error) : "");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!detail || !verdict) return;
    if (verdict === "violation" && !reason.trim()) {
      setLocalError("Vui lòng nhập lý do vi phạm.");
      return;
    }
    setLocalError("");
    setSaved(false);
    const lines = detail.source.split(/\r\n|\n|\r/);
    const finalReason =
      verdict === "violation"
        ? reason.trim()
        : reason.trim() || "Xác nhận đạt ràng buộc";
    let evidence: { line: number; text: string }[] = [];
    if (verdict === "violation") {
      if (selectedLines.length > 0) {
        evidence = [...selectedLines]
          .sort((a, b) => a - b)
          .map((line) => ({ line, text: lines[line - 1] ?? "" }));
      } else if (detail.evidence.length > 0) {
        evidence = detail.evidence.map((e) => ({ line: e.line, text: e.text }));
      } else {
        const fallbackIndex = lines.findIndex((l) => l.trim().length > 0);
        const fallbackLine = fallbackIndex >= 0 ? fallbackIndex + 1 : 1;
        evidence = [
          { line: fallbackLine, text: lines[fallbackLine - 1] ?? "source" },
        ];
      }
    }
    try {
      await saveMutation.mutateAsync({
        labId,
        reviewId,
        input: {
          verdict,
          evidence,
          reason: finalReason,
          expectedVersion: detail.version,
          expectedRevision: detail.revision,
        },
      });
      setVerdict("");
      setSelectedLines([]);
      setReason("");
      setSaved(true);
      onSaved();
    } catch (e) {
      setLocalError(message(e));
    }
  }

  const sourceLines = detail ? detail.source.split(/\r\n|\n|\r/) : [];

  return (
    <article className="form-card review-editor">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
        <h2 className="text-base font-bold text-slate-800">
          Chi tiết thẩm định
        </h2>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setLocalError("");
            setVerdict("");
            setSelectedLines([]);
            setReason("");
            setSaved(false);
            void detailQuery.refetch();
          }}
          className={
            "inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border " +
            "border-slate-200 bg-white hover:bg-slate-50 text-slate-700 " +
            "transition-colors font-medium cursor-pointer"
          }
        >
          <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
          Tải lại chi tiết
        </button>
      </div>
      {error && (
        <p role="alert" className="review-error">
          {error}
        </p>
      )}
      {!detail ? (
        <p>
          {error
            ? "Chọn mục khác hoặc tải lại chi tiết để tiếp tục."
            : "Đang tải chi tiết…"}
        </p>
      ) : (
        <>
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded text-xs font-bold bg-slate-200 text-slate-800">
                    {detail.constraintId}
                  </span>
                  <span className={`review-badge review-${detail.verdict}`}>
                    {verdictName[detail.verdict]}
                  </span>
                  <span
                    className={
                      "text-xs text-slate-500 bg-white px-2 py-0.5 rounded border " +
                      "border-slate-200 font-medium"
                    }
                  >
                    {detail.origin === "hard"
                      ? "Luật cứng"
                      : detail.origin === "model"
                        ? "Đề xuất Model"
                        : "Hệ thống"}
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900 m-0">
                  {detail.constraintText}
                </h2>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xs text-slate-500 block">
                  Mức phạt nếu vi phạm
                </span>
                <span className="text-lg font-bold text-rose-600">
                  -{detail.deduction}
                </span>
                <span className="text-xs text-slate-500"> / 10 điểm</span>
              </div>
            </div>

            <div className="mt-3.5 pt-3 border-t border-slate-200/80">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 mb-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>
                  Đề xuất từ{" "}
                  {detail.origin === "model" ? "Model AI" : "Hệ thống"}:{" "}
                  {reasonName[detail.reason] ?? detail.reason}
                </span>
              </div>
              {detail.explanation && (
                <p
                  className={
                    "text-xs text-slate-700 bg-white p-2.5 rounded-md border " +
                    "border-slate-200/70 font-mono leading-relaxed mt-1 mb-0"
                  }
                >
                  {detail.explanation}
                </p>
              )}
            </div>

            {detail.evidence.length > 0 && (
              <details className="mt-2.5 text-xs">
                <summary
                  className={
                    "font-semibold text-slate-600 cursor-pointer " +
                    "hover:text-slate-900 transition-colors"
                  }
                >
                  Bằng chứng của đề xuất ({detail.evidence.length} dòng)
                </summary>
                <div className="mt-1.5 space-y-1 bg-amber-50/50 p-2 rounded border border-amber-200/60 font-mono">
                  {detail.evidence.map((e) => (
                    <div key={e.line} className="text-slate-800">
                      <span className="text-amber-700 font-semibold mr-2">
                        Dòng {e.line}:
                      </span>
                      <code>{e.text}</code>
                    </div>
                  ))}
                </div>
              </details>
            )}

            {detail.decision && (
              <div className="mt-3 p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs">
                <div className="flex items-center justify-between mb-1">
                  <strong className="text-emerald-800 block">
                    Quyết định hiện tại: {verdictName[detail.decision.verdict]}
                  </strong>
                  <span
                    className={`font-semibold ${
                      detail.decision.verdict === "violation"
                        ? "text-rose-600"
                        : "text-emerald-700"
                    }`}
                  >
                    {detail.decision.verdict === "violation"
                      ? `Trừ -${detail.deduction} điểm`
                      : "Trừ 0 điểm (Hợp lệ)"}
                  </span>
                </div>
                <p className="text-slate-700 m-0">{detail.decision.reason}</p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between mt-6 mb-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 m-0">
                <FileCode className="w-4 h-4 text-emerald-600" />
                Mã nguồn nộp bài
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 mb-0">
                Chọn các dòng làm bằng chứng nếu muốn chỉ định vị trí vi phạm cụ
                thể (tùy chọn).
              </p>
            </div>
            <div className="flex items-center gap-2">
              {detail.evidence.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLines(detail.evidence.map((e) => e.line));
                  }}
                  className={
                    "inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium " +
                    "rounded-md bg-amber-50 text-amber-700 hover:bg-amber-100 border " +
                    "border-amber-200 transition-colors cursor-pointer"
                  }
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Chọn dòng đề xuất ({detail.evidence.length})
                </button>
              )}
              {selectedLines.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedLines([])}
                  className={
                    "inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md " +
                    "bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors " +
                    "cursor-pointer"
                  }
                >
                  <X className="w-3 h-3" />
                  Bỏ chọn ({selectedLines.length})
                </button>
              )}
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
            <div
              className={
                "flex items-center justify-between px-3.5 py-2 bg-slate-50 border-b " +
                "border-slate-200 text-xs font-mono text-slate-600"
              }
            >
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300"></span>
                <span className="font-semibold text-slate-700">source.cpp</span>
                <span className="text-slate-400">•</span>
                <span>{sourceLines.length} dòng</span>
              </div>
              <div className="text-[11px] text-slate-500">
                {selectedLines.length > 0
                  ? `Đã chọn ${selectedLines.length} dòng`
                  : "Click vào dòng để chọn/bỏ chọn"}
              </div>
            </div>
            <div
              className={
                "overflow-x-auto max-h-[500px] divide-y divide-slate-100/60 " +
                "font-mono text-xs select-none"
              }
            >
              {sourceLines.map((text, index) => {
                const lineNum = index + 1;
                const isSelected = selectedLines.includes(lineNum);
                const isProposed = detail.evidence.some(
                  (e) => e.line === lineNum,
                );
                return (
                  <label
                    key={index}
                    className={
                      "flex items-stretch min-w-full hover:bg-slate-50/90 " +
                      "cursor-pointer transition-colors " +
                      `${
                        isSelected
                          ? "bg-amber-50/80 hover:bg-amber-100/70"
                          : isProposed
                            ? "bg-amber-50/30"
                            : ""
                      }`
                    }
                  >
                    <div className="w-8 shrink-0 flex items-center justify-center py-1.5 bg-slate-50/50">
                      <input
                        type="checkbox"
                        aria-label={`Chọn dòng ${lineNum}`}
                        checked={isSelected}
                        disabled={
                          busy ||
                          !text.trim() ||
                          (selectedLines.length >= 20 && !isSelected)
                        }
                        onChange={(e) =>
                          setSelectedLines((prev) =>
                            e.target.checked
                              ? [...prev, lineNum]
                              : prev.filter((n) => n !== lineNum),
                          )
                        }
                        className={
                          "h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 " +
                          "focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                        }
                      />
                    </div>
                    <div
                      className={
                        "w-11 shrink-0 pr-2.5 py-1.5 text-right text-slate-400 border-r " +
                        "border-slate-200/80 font-mono text-[11px] flex items-center justify-end " +
                        "bg-slate-50/30"
                      }
                    >
                      {lineNum}
                    </div>
                    <div
                      className={`w-1 shrink-0 ${
                        isSelected
                          ? "bg-amber-500"
                          : isProposed
                            ? "bg-amber-400/80"
                            : "bg-transparent"
                      }`}
                    />
                    <code
                      className={
                        "flex-1 pl-3.5 pr-6 py-1.5 whitespace-pre font-mono text-xs text-slate-800 " +
                        "leading-relaxed font-normal"
                      }
                    >
                      {text || " "}
                    </code>
                  </label>
                );
              })}
            </div>
          </div>

          <form onSubmit={submit} className="review-decision mt-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 m-0">
                  Quyết định của TA / Giảng viên
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 mb-0">
                  Đề xuất không tự trở thành khoản trừ. Bạn chủ động chọn kết
                  quả xác nhận.
                </p>
              </div>
              {detail.decision && (
                <span className="text-xs px-2.5 py-1 rounded bg-slate-100 text-slate-700 font-medium">
                  Đã có quyết định: {verdictName[detail.decision.verdict]}
                </span>
              )}
            </div>

            <fieldset disabled={busy} className="mt-2">
              <legend className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                Kết quả xác nhận
              </legend>
              <div className="grid grid-cols-2 gap-3">
                <label
                  className={`flex items-center gap-3 p-3.5 rounded-lg border cursor-pointer transition-all ${
                    verdict === "pass"
                      ? "border-emerald-600 bg-emerald-50/60 shadow-xs"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <input
                    type="radio"
                    name={`verdict-${reviewId}`}
                    checked={verdict === "pass"}
                    onChange={() => {
                      setVerdict("pass");
                      setSelectedLines([]);
                    }}
                    required
                    className="h-4 w-4 text-emerald-600 accent-emerald-600"
                  />
                  <div>
                    <span className="font-semibold text-sm text-slate-900 block">
                      Đạt (Hợp lệ)
                    </span>
                    <span className="text-xs text-slate-500">
                      Không trừ điểm ràng buộc này
                    </span>
                  </div>
                </label>

                <label
                  className={`flex items-center gap-3 p-3.5 rounded-lg border cursor-pointer transition-all ${
                    verdict === "violation"
                      ? "border-rose-600 bg-rose-50/60 shadow-xs"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <input
                    type="radio"
                    name={`verdict-${reviewId}`}
                    checked={verdict === "violation"}
                    onChange={() => setVerdict("violation")}
                    required
                    className="h-4 w-4 text-rose-600 accent-rose-600"
                  />
                  <div>
                    <span className="font-semibold text-sm text-slate-900 block">
                      Vi phạm
                    </span>
                    <span className="text-xs text-slate-500">
                      Xác nhận trừ {detail.deduction} điểm
                    </span>
                  </div>
                </label>
              </div>
            </fieldset>

            {verdict === "violation" ? (
              <div className="space-y-2 mt-3">
                <label className="block text-sm font-semibold text-slate-800">
                  Lý do vi phạm <span className="text-rose-500">*</span>
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Mô tả lý do xác nhận vi phạm (ví dụ: Sử dụng hàm std::sort ở dòng 14)..."
                    required
                    maxLength={1000}
                    rows={3}
                    className={
                      "mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm " +
                      "focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-200 " +
                      "transition-all"
                    }
                  />
                </label>
                <p className="text-xs text-slate-500">
                  {selectedLines.length > 0 ? (
                    <span>
                      Đã chọn <strong>{selectedLines.length}/20</strong> dòng
                      bằng chứng cụ thể.
                    </span>
                  ) : (
                    <span className="text-slate-500 italic">
                      Giảng viên chỉ cần nhập lý do vi phạm. Chọn dòng bằng
                      chứng là tùy chọn (nếu không chọn, hệ thống sẽ tự động gán
                      từ đề xuất).
                    </span>
                  )}
                </p>
              </div>
            ) : verdict === "pass" ? (
              <div className="space-y-1.5 mt-3">
                <label className="block text-sm font-semibold text-slate-800">
                  Ghi chú / Lý do (Không bắt buộc)
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Mặc định: Xác nhận đạt ràng buộc"
                    maxLength={1000}
                    rows={2}
                    className={
                      "mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm " +
                      "focus:border-emerald-500 focus:outline-none focus:ring-2 " +
                      "focus:ring-emerald-200 transition-all"
                    }
                  />
                </label>
              </div>
            ) : null}

            <div className="flex items-center justify-between pt-2">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={
                  busy ||
                  !verdict ||
                  (verdict === "violation" && !reason.trim())
                }
              >
                {busy ? "Đang lưu…" : "Lưu quyết định"}
              </button>
              {saved && (
                <p
                  role="status"
                  className="text-xs text-emerald-700 font-medium m-0"
                >
                  ✓ Đã lưu quyết định thành công.
                </p>
              )}
            </div>
          </form>
          <details>
            <summary>Lịch sử quyết định ({detail.history.length})</summary>
            <ol>
              {detail.history.map((event) => (
                <li key={event.version}>
                  <strong>
                    {event.previousVerdict} → {event.decision.verdict}
                  </strong>
                  <p>{event.decision.reason}</p>
                  <small>
                    TA {event.decision.actorId} ·{" "}
                    {new Date(event.decision.decidedAt).toLocaleString("vi-VN")}
                  </small>
                </li>
              ))}
            </ol>
          </details>
        </>
      )}
    </article>
  );
}
