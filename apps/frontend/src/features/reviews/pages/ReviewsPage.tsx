import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FileCode, Sparkles, X, RotateCcw } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { ApiError, requestJson } from "../../../lib/api-client";
import { fetchReviewQueue, fetchReview, saveReview } from "../api";
import type { ReviewDetail, ReviewList } from "../types";
import type { CatalogPage, LabSummary } from "../../catalog/types";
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
  return <ReviewWorkspace key={session.token} token={session.token} />;
}
function ReviewWorkspace({ token }: { token: string }) {
  const [params, setParams] = useSearchParams();
  const [lab, setLab] = useState(params.get("labId") ?? "");
  const [activeLab, setActiveLab] = useState("");
  const [queue, setQueue] = useState<ReviewList | null>(null);
  const [selected, setSelected] = useState("");
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [labList, setLabList] = useState<LabSummary[]>([]);
  const [loadingLabs, setLoadingLabs] = useState(true);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    const controller = new AbortController();
    requestJson<CatalogPage<LabSummary>>("/labs", {
      token,
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          setLabList(data.items);
          setLoadingLabs(false);
          const initial = params.get("labId");
          if (initial) {
            setLab(initial);
            void load(initial);
          } else if (data.items.length > 0 && !lab) {
            setLab(data.items[0].labId);
            setParams({ labId: data.items[0].labId });
            void load(data.items[0].labId);
          }
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadingLabs(false);
      });
    return () => controller.abort();
  }, [token]);

  async function load(
    target: string,
    page = 1,
    showAll = all,
    clearSelection = true,
  ) {
    if (!target.trim()) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setBusy(true);
    if (clearSelection && target !== activeLab) {
      setQueue(null);
      setSelected("");
    }
    setActiveLab(target);
    setAll(showAll);
    try {
      const data = await fetchReviewQueue(
        target,
        token,
        controller.signal,
        page,
        showAll,
      );
      if (!controller.signal.aborted) setQueue(data);
    } catch (e) {
      if (!controller.signal.aborted) setError(message(e));
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const target = lab.trim();
    if (!target) return;
    setParams({ labId: target });
    void load(target);
  }
  return (
    <section className="review-workspace">
      <header>
        <p className="eyebrow">DÀNH CHO TRỢ GIẢNG</p>
        <h1>Hàng chờ duyệt</h1>
        <p>
          Đối chiếu đề xuất với code gốc và ghi quyết định của bạn. Kết quả chưa
          được công bố cho sinh viên.
        </p>
      </header>

      {/* Lab Selector for TA */}
      <div className="review-lab-selector-card">
        <div className="review-lab-selector-header">
          <h2>Chọn bài lab cần duyệt</h2>
          {loadingLabs && (
            <span className="review-muted">Đang tải danh sách bài lab…</span>
          )}
        </div>

        {labList.length > 0 ? (
          <div className="lab-chips-grid">
            {labList.map((item) => (
              <button
                key={item.labId}
                type="button"
                className={`lab-chip-btn ${activeLab === item.labId ? "active" : ""}`}
                disabled={busy}
                onClick={() => {
                  setLab(item.labId);
                  setParams({ labId: item.labId });
                  void load(item.labId);
                }}
              >
                <span className="lab-chip-title">{item.title}</span>
                <span className="lab-chip-meta">
                  <span className="font-mono">{item.labId}</span>
                  <span>•</span>
                  <span>{item.className}</span>
                </span>
              </button>
            ))}
          </div>
        ) : !loadingLabs ? (
          <p className="review-muted">
            Chưa có bài lab nào được tạo trong các lớp bạn phụ trách.
          </p>
        ) : null}

        <form onSubmit={submit} className="review-toolbar">
          <label>
            Hoặc nhập trực tiếp mã lab:
            <input
              value={lab}
              onChange={(e) => setLab(e.target.value)}
              placeholder="lab-..."
              required
              pattern="lab-[a-z0-9][a-z0-9-]{0,59}"
            />
          </label>
          <button type="submit" disabled={busy || !lab.trim()}>
            {busy ? "Đang tải…" : "Mở hàng chờ duyệt"}
          </button>
        </form>
      </div>
      {error && (
        <p role="alert" className="review-error">
          {error}
        </p>
      )}
      {activeLab && (
        <div className="review-tabs" role="group" aria-label="Phạm vi xem">
          <button
            type="button"
            aria-pressed={!all}
            disabled={busy}
            onClick={() => void load(activeLab, 1, false, false)}
          >
            Cần duyệt
          </button>
          <button
            type="button"
            aria-pressed={all}
            disabled={busy}
            onClick={() => void load(activeLab, 1, true, false)}
          >
            Tất cả ràng buộc
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void load(activeLab, queue?.pagination.page ?? 1, all, false)
            }
          >
            Tải lại
          </button>
        </div>
      )}
      {queue && (
        <div className="review-grid">
          <aside className="form-card review-list">
            <h2>
              {all ? "Tất cả ràng buộc" : "Cần TA duyệt"}{" "}
              <span className="review-count">{queue.pagination.total}</span>
            </h2>
            <p className="review-muted">
              Chỉ bài nộp mới nhất được tính. Hàng chờ gồm mọi vi phạm, chưa
              chắc chắn và mẫu 10% đạt.
            </p>
            {queue.items.length === 0 && (
              <p>Không có mục nào trong trang này.</p>
            )}
            <ul>
              {queue.items.map((item) => (
                <li key={item.reviewId}>
                  <button
                    type="button"
                    className="review-item"
                    aria-pressed={selected === item.reviewId}
                    onClick={() => setSelected(item.reviewId)}
                  >
                    <strong>
                      {item.constraintId ?? "Ràng buộc"} ·{" "}
                      {item.verdict
                        ? verdictName[item.verdict]
                        : "Chờ kiểm tra"}
                    </strong>
                    <span>{item.constraintText ?? item.submissionId}</span>
                    <small>
                      {item.status === "completed"
                        ? "Đã duyệt"
                        : item.sampledPass
                          ? "Mẫu đạt cần kiểm tra"
                          : "Chưa duyệt"}{" "}
                      · {item.deduction ?? 0} điểm trừ nếu xác nhận
                    </small>
                    <small title={item.submissionId}>
                      Bài {item.submissionId.slice(-10)} ·{" "}
                      {new Date(item.submittedAt).toLocaleString("vi-VN")}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
            <div className="review-pagination">
              <button
                type="button"
                disabled={busy || queue.pagination.page <= 1}
                onClick={() => void load(activeLab, queue.pagination.page - 1)}
              >
                Trước
              </button>
              <span>Trang {queue.pagination.page}</span>
              <button
                type="button"
                disabled={busy || queue.pagination.nextPage === null}
                onClick={() => void load(activeLab, queue.pagination.nextPage!)}
              >
                Sau
              </button>
            </div>
          </aside>
          {selected ? (
            <ReviewEditor
              key={`${activeLab}:${selected}`}
              labId={activeLab}
              reviewId={selected}
              token={token}
              onSaved={() =>
                void load(activeLab, queue.pagination.page, all, false)
              }
            />
          ) : (
            <div className="form-card review-placeholder">
              <h2>Chọn một ràng buộc</h2>
              <p>Xem code gốc, bằng chứng và lịch sử trước khi quyết định.</p>
            </div>
          )}
        </div>
      )}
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
  const [detail, setDetail] = useState<ReviewDetail | null>(null);
  const [reload, setReload] = useState(0);
  const [verdict, setVerdict] = useState<"" | "pass" | "violation">("");
  const [selectedLines, setSelectedLines] = useState<number[]>([]);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    fetchReview(labId, reviewId, token, c.signal)
      .then(setDetail)
      .catch((e) => {
        if (!c.signal.aborted) setError(message(e));
      });
    return () => c.abort();
  }, [labId, reviewId, token, reload]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!detail || !verdict) return;
    if (verdict === "violation" && !reason.trim()) {
      setError("Vui lòng nhập lý do vi phạm.");
      return;
    }
    setBusy(true);
    setError("");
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
      const data = await saveReview(
        labId,
        reviewId,
        {
          verdict,
          evidence,
          reason: finalReason,
          expectedVersion: detail.version,
          expectedRevision: detail.revision,
        },
        token,
      );
      setDetail(data);
      setVerdict("");
      setSelectedLines([]);
      setReason("");
      setSaved(true);
      onSaved();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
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
            setDetail(null);
            setError("");
            setVerdict("");
            setSelectedLines([]);
            setReason("");
            setSaved(false);
            setReload((value) => value + 1);
          }}
          className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors font-medium cursor-pointer"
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
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-200 text-slate-800">
                    {detail.constraintId}
                  </span>
                  <span className={`review-badge review-${detail.verdict}`}>
                    {verdictName[detail.verdict]}
                  </span>
                  <span className="text-xs text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200 font-medium">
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
                  Mức trừ quy định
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
                <p className="text-xs text-slate-700 bg-white p-2.5 rounded-md border border-slate-200/70 font-mono leading-relaxed mt-1 mb-0">
                  {detail.explanation}
                </p>
              )}
            </div>

            {detail.evidence.length > 0 && (
              <details className="mt-2.5 text-xs">
                <summary className="font-semibold text-slate-600 cursor-pointer hover:text-slate-900 transition-colors">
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
                <strong className="text-emerald-800 block mb-0.5">
                  Quyết định hiện tại: {verdictName[detail.decision.verdict]}
                </strong>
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
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Chọn dòng đề xuất ({detail.evidence.length})
                </button>
              )}
              {selectedLines.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedLines([])}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  Bỏ chọn ({selectedLines.length})
                </button>
              )}
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
            <div className="flex items-center justify-between px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs font-mono text-slate-600">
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
            <div className="overflow-x-auto max-h-[500px] divide-y divide-slate-100/60 font-mono text-xs select-none">
              {sourceLines.map((text, index) => {
                const lineNum = index + 1;
                const isSelected = selectedLines.includes(lineNum);
                const isProposed = detail.evidence.some(
                  (e) => e.line === lineNum,
                );
                return (
                  <label
                    key={index}
                    className={`flex items-stretch min-w-full hover:bg-slate-50/90 cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-amber-50/80 hover:bg-amber-100/70"
                        : isProposed
                          ? "bg-amber-50/30"
                          : ""
                    }`}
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
                        className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                      />
                    </div>
                    <div className="w-11 shrink-0 pr-2.5 py-1.5 text-right text-slate-400 border-r border-slate-200/80 font-mono text-[11px] flex items-center justify-end bg-slate-50/30">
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
                    <code className="flex-1 pl-3.5 pr-6 py-1.5 whitespace-pre font-mono text-xs text-slate-800 leading-relaxed font-normal">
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
                <span className="text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-medium">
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
                    className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-200 transition-all"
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
                    className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200 transition-all"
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
