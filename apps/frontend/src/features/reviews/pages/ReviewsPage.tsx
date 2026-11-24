import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";
import { ApiError } from "../../../lib/api-client";
import { fetchReviewQueue, fetchReview, saveReview } from "../api";
import type { ReviewDetail, ReviewList } from "../types";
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
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function load(
    target: string,
    page = 1,
    showAll = all,
    clearSelection = true,
  ) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setBusy(true);
    if (clearSelection) {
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
      <form onSubmit={submit} className="form-card review-toolbar">
        <label>
          Mã lab
          <input
            value={lab}
            onChange={(e) => setLab(e.target.value)}
            placeholder="lab-..."
            required
            pattern="lab-[a-z0-9][a-z0-9-]{0,59}"
          />
        </label>
        <button type="submit" disabled={busy}>
          {busy ? "Đang tải…" : "Mở lab"}
        </button>
      </form>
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
            onClick={() => void load(activeLab, 1, false)}
          >
            Cần duyệt
          </button>
          <button
            type="button"
            aria-pressed={all}
            disabled={busy}
            onClick={() => void load(activeLab, 1, true)}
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
    setBusy(true);
    setError("");
    setSaved(false);
    const lines = detail.source.split(/\r\n|\n|\r/);
    try {
      const data = await saveReview(
        labId,
        reviewId,
        {
          verdict,
          evidence:
            verdict === "violation"
              ? [...selectedLines]
                  .sort((a, b) => a - b)
                  .map((line) => ({ line, text: lines[line - 1]! }))
              : [],
          reason,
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
  return (
    <article className="form-card review-editor">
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
      >
        Tải lại chi tiết
      </button>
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
          <header>
            <h2>
              {detail.constraintId} · {detail.constraintText}
            </h2>
            <p>
              Mức trừ do TA đặt: <strong>{detail.deduction} / 10</strong>
            </p>
            <span className={`review-badge review-${detail.verdict}`}>
              {verdictName[detail.verdict]}
            </span>{" "}
            <small>
              {detail.origin === "hard"
                ? "Luật cứng"
                : detail.origin === "model"
                  ? "Model"
                  : "Hệ thống"}
            </small>
          </header>
          <p>{reasonName[detail.reason] ?? detail.reason}</p>
          {detail.explanation && <p>{detail.explanation}</p>}
          {detail.evidence.length > 0 && (
            <details open>
              <summary>Bằng chứng của đề xuất</summary>
              {detail.evidence.map((e) => (
                <pre key={e.line}>
                  Dòng {e.line}: {e.text}
                </pre>
              ))}
            </details>
          )}
          {detail.decision && (
            <div className="review-confirmed">
              <strong>
                Quyết định hiện tại: {verdictName[detail.decision.verdict]}
              </strong>
              <p>{detail.decision.reason}</p>
            </div>
          )}
          <h3>Code gốc</h3>
          <p className="review-muted">
            Chọn các dòng làm bằng chứng nếu xác nhận vi phạm.
          </p>
          <div className="review-source">
            {detail.source.split(/\r\n|\n|\r/).map((text, index) => (
              <label
                key={index}
                className={
                  detail.evidence.some((e) => e.line === index + 1)
                    ? "review-line proposed"
                    : "review-line"
                }
              >
                <input
                  type="checkbox"
                  aria-label={`Chọn dòng ${index + 1}`}
                  checked={selectedLines.includes(index + 1)}
                  disabled={
                    busy ||
                    !text.trim() ||
                    (selectedLines.length >= 20 &&
                      !selectedLines.includes(index + 1))
                  }
                  onChange={(e) =>
                    setSelectedLines((previous) =>
                      e.target.checked
                        ? [...previous, index + 1]
                        : previous.filter((n) => n !== index + 1),
                    )
                  }
                />
                <span className="review-line-number">{index + 1}</span>
                <code>{text || " "}</code>
              </label>
            ))}
          </div>
          <form onSubmit={submit} className="review-decision">
            <h3>Quyết định của TA</h3>
            <p>
              Đề xuất không tự trở thành khoản trừ. Bạn phải chủ động chọn kết
              quả.
            </p>
            <fieldset disabled={busy}>
              <legend>Kết quả xác nhận</legend>
              <label>
                <input
                  type="radio"
                  name={`verdict-${reviewId}`}
                  checked={verdict === "pass"}
                  onChange={() => {
                    setVerdict("pass");
                    setSelectedLines([]);
                  }}
                  required
                />{" "}
                Đạt
              </label>
              <label>
                <input
                  type="radio"
                  name={`verdict-${reviewId}`}
                  checked={verdict === "violation"}
                  onChange={() => setVerdict("violation")}
                  required
                />{" "}
                Vi phạm
              </label>
            </fieldset>
            <label>
              Lý do
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                maxLength={1000}
                rows={3}
              />
            </label>
            {verdict === "violation" && (
              <p>Đã chọn {selectedLines.length}/20 dòng bằng chứng.</p>
            )}
            <button
              type="submit"
              disabled={
                busy ||
                !verdict ||
                !reason.trim() ||
                (verdict === "violation" && !selectedLines.length)
              }
            >
              {busy ? "Đang lưu…" : "Lưu quyết định"}
            </button>
            {saved && (
              <p role="status">
                Đã lưu quyết định và lịch sử. Điểm chưa được công bố.
              </p>
            )}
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
