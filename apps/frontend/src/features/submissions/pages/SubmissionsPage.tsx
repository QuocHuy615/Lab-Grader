import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ChangeEvent,
} from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";
import { ApiError, requestJson } from "../../../lib/api-client";
import { getSubmission, submitCode } from "../api";
import type { SubmissionReceipt } from "../types";
import type { CatalogPage, LabSummary } from "../../catalog/types";
import { watchSubmission } from "../submission.polling";
import { SubmissionResult } from "../SubmissionResult";

interface StoredSubmission {
  submissionId: string;
  labId: string;
  submittedAt: string;
  status: string;
  verdict?: string;
}

function getStoredSubmissions(
  userId?: string,
): Record<string, StoredSubmission> {
  try {
    const key = `leetkob_submissions_${userId || "student"}`;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveStoredSubmission(
  userId: string | undefined,
  sub: StoredSubmission,
) {
  try {
    const key = `leetkob_submissions_${userId || "student"}`;
    const all = getStoredSubmissions(userId);
    all[sub.labId] = sub;
    localStorage.setItem(key, JSON.stringify(all));
  } catch {
    // ignore
  }
}

const statuses: Record<string, { label: string; class: string }> = {
  queued: { label: "Đang chờ chấm", class: "status-queued" },
  running: { label: "Đang biên dịch & chấm Sandbox", class: "status-running" },
  completed: { label: "Đã có kết quả chấm test", class: "status-completed" },
  failed: { label: "Xử lý thất bại", class: "status-failed" },
};

const SAMPLE_CODE = `// LeeTKOB Solution C++17
#include <iostream>
#include <vector>
#include <numeric>

int main() {
    std::ios_base::sync_with_stdio(false);
    std::cin.tie(NULL);

    int n;
    if (!(std::cin >> n)) return 0;

    std::vector<long long> a(n);
    long long sum = 0;
    for (int i = 0; i < n; ++i) {
        std::cin >> a[i];
        sum += a[i];
    }

    std::cout << sum << "\\n";
    return 0;
}
`;

export function SubmissionsPage() {
  const { session } = useAuth();
  const location = useLocation();

  if (!session) {
    return (
      <div className="submission-auth-guard">
        <div className="auth-guard-card">
          <div className="guard-icon">
            <svg
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
            >
              <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
              <polyline points="10 17 15 12 10 7" />
              <line x1="15" y1="12" x2="3" y2="12" />
            </svg>
          </div>
          <h2>Yêu cầu đăng nhập Sinh viên</h2>
          <p>
            Bạn cần đăng nhập bằng tài khoản Sinh viên để nộp bài làm C++ và
            nhận mã biên nhận.
          </p>
          <Link
            to="/login"
            state={{ returnTo: location.pathname + location.search }}
            className="btn btn-primary btn-lg"
          >
            Đến trang đăng nhập →
          </Link>
        </div>
      </div>
    );
  }

  if (session.user.role !== "student") {
    return (
      <div className="submission-auth-guard">
        <div className="auth-guard-card">
          <div className="guard-icon warning">
            <svg
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>
          <h2>Dành cho tài khoản Sinh viên</h2>
          <p>
            Tài khoản hiện tại của bạn là{" "}
            <strong>{session.user.role.toUpperCase()}</strong>. Chức năng nộp
            bài thi được cấu hình riêng cho sinh viên thực hành.
          </p>
          <Link to="/labs" className="btn btn-outline">
            Quay lại trang quản lý lab
          </Link>
        </div>
      </div>
    );
  }

  return <SubmissionForm key={session.token} token={session.token} />;
}

function SubmissionForm({ token }: { token: string }) {
  const auth = useAuth();
  const [params, setParams] = useSearchParams();
  const [labId, setLabId] = useState(params.get("labId") ?? "");
  const [source, setSource] = useState("");
  const [lookup, setLookup] = useState("");
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [trackingError, setTrackingError] = useState("");
  const [trackingEpoch, setTrackingEpoch] = useState(0);
  const [labs, setLabs] = useState<LabSummary[]>([]);
  const [loadingLabs, setLoadingLabs] = useState(true);
  const [manualLabInput, setManualLabInput] = useState(false);
  const [savedSubmissions, setSavedSubmissions] = useState<
    Record<string, StoredSubmission>
  >(() => getStoredSubmissions(auth.session?.user.userId));
  const stopTracking = useRef<() => void>(() => {});
  const manualRead = useRef<AbortController | null>(null);
  const receiptPanel = useRef<HTMLDivElement | null>(null);
  const autoScrollOnReceipt = useRef(false);
  const bytes = new TextEncoder().encode(source).byteLength;

  function revealReceipt() {
    receiptPanel.current?.focus({ preventScroll: true });
    receiptPanel.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  function handleSelectLab(selectedId: string) {
    setLabId(selectedId);
    setParams({ labId: selectedId });
    setError("");
    const stored = savedSubmissions[selectedId];
    if (stored) {
      setLookup(stored.submissionId);
      setBusy(true);
      getSubmission(stored.submissionId, token)
        .then((latest) => {
          setReceipt(latest);
          const updated: StoredSubmission = {
            submissionId: latest.submissionId,
            labId: latest.labId,
            submittedAt: latest.submittedAt,
            status: latest.status,
            verdict: latest.result?.verdict,
          };
          saveStoredSubmission(auth.session?.user.userId, updated);
          setSavedSubmissions(getStoredSubmissions(auth.session?.user.userId));
          setTrackingEpoch((v) => v + 1);
        })
        .catch(() => {
          setReceipt({
            submissionId: stored.submissionId,
            labId: stored.labId,
            language: "cpp17",
            status: stored.status as SubmissionReceipt["status"],
            submittedAt: stored.submittedAt,
          });
        })
        .finally(() => setBusy(false));
    } else {
      setReceipt(null);
      setLookup("");
    }
  }

  // Load student's enrolled labs
  useEffect(() => {
    const controller = new AbortController();
    requestJson<CatalogPage<LabSummary>>("/labs", {
      token,
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          setLabs(data.items);
          setLoadingLabs(false);
          const initialLab =
            params.get("labId") ||
            (data.items.length > 0 ? data.items[0].labId : "");
          if (initialLab && !labId) {
            handleSelectLab(initialLab);
          } else if (labId && !receipt) {
            handleSelectLab(labId);
          }
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadingLabs(false);
      });
    return () => controller.abort();
  }, [token]);

  // Reveal a newly received/looked-up submission once on explicit action. Poll updates
  // or passive lab browsing must not pull the student away or jump the viewport.
  useEffect(() => {
    if (receipt?.submissionId && autoScrollOnReceipt.current) {
      revealReceipt();
      autoScrollOnReceipt.current = false;
    }
  }, [receipt?.submissionId]);

  useEffect(() => () => manualRead.current?.abort(), []);
  useEffect(() => {
    if (!receipt) return;
    const stop = watchSubmission({
      initial: receipt,
      load: (id, signal) => getSubmission(id, token, signal),
      onUpdate: (next) => {
        setReceipt(next);
        setTrackingError("");
        const updated: StoredSubmission = {
          submissionId: next.submissionId,
          labId: next.labId,
          submittedAt: next.submittedAt,
          status: next.status,
          verdict: next.result?.verdict,
        };
        saveStoredSubmission(auth.session?.user.userId, updated);
        setSavedSubmissions(getStoredSubmissions(auth.session?.user.userId));
      },
      onError: (failure) => {
        if (failure instanceof ApiError) {
          if (failure.status === 401) auth.clear();
          if (failure.status === 403 || failure.status === 404)
            setReceipt(null);
        }
        setTrackingError(
          "Tự động cập nhật đã dừng. Hãy nhấn Tra cứu ngay để tải lại kết quả.",
        );
      },
    });
    stopTracking.current = stop;
    return stop;
  }, [receipt?.submissionId, token, trackingEpoch]);

  function report(error: unknown, submitting = false) {
    if (error instanceof ApiError) {
      if (error.status === 401) auth.clear();
      const message =
        error.status === 409
          ? "Bài lab chưa mở nhận bài hoặc đã quá hạn chót nộp bài (Deadline)."
          : error.status === 404
            ? "Không tìm thấy mã lab hoặc bạn không có quyền xem bài nộp này."
            : error.status === 400 || error.status === 413
              ? "Vui lòng kiểm tra mã lab, mã bài nộp và mã nguồn UTF-8 tối đa 64 KiB."
              : error.message;
      setError(message);
    } else {
      setError(
        submitting
          ? "Chưa xác nhận được máy chủ đã nhận bài. Không tự động gửi lại; vui lòng kiểm tra kết nối mạng."
          : "Không thể tải trạng thái bài nộp. Vui lòng thử lại.",
      );
    }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    if (file.size > 65_536) {
      setError("Dung lượng file vượt quá giới hạn 64 KiB.");
      return;
    }
    setBusy(true);
    try {
      const text = new TextDecoder("utf-8", {
        fatal: true,
        ignoreBOM: true,
      }).decode(await file.arrayBuffer());
      if (text.includes("\0")) throw new Error("NUL");
      setSource(text);
    } catch {
      setError(
        "File tải lên phải là mã nguồn UTF-8 hợp lệ và không chứa ký tự NUL.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!/^lab-[a-z0-9][a-z0-9-]{0,59}$/.test(labId.trim())) {
      setError("Mã bài lab không hợp lệ (định dạng đúng: lab-...).");
      return;
    }
    if (
      !source.trim() ||
      bytes > 65_536 ||
      /[\uD800-\uDFFF]/u.test(source) ||
      source.includes("\0")
    ) {
      setError("Mã nguồn phải là chuỗi UTF-8 không rỗng, tối đa 64 KiB.");
      return;
    }
    stopTracking.current();
    manualRead.current?.abort();
    setTrackingError("");
    setBusy(true);
    autoScrollOnReceipt.current = true;
    try {
      const result = await submitCode(labId.trim(), source, token);
      setReceipt(result);
      setLookup(result.submissionId);
      const newStored: StoredSubmission = {
        submissionId: result.submissionId,
        labId: result.labId,
        submittedAt: result.submittedAt,
        status: result.status,
      };
      saveStoredSubmission(auth.session?.user.userId, newStored);
      setSavedSubmissions(getStoredSubmissions(auth.session?.user.userId));
      setTrackingEpoch((value) => value + 1);
    } catch (error) {
      report(error, true);
      if (receipt)
        setTrackingError(
          "Tự động cập nhật đã dừng. Bạn có thể tra cứu lại mã bài đã nhận.",
        );
    } finally {
      setBusy(false);
    }
  }

  async function refresh(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!/^sub-[a-f0-9]{32}$/.test(lookup.trim())) {
      setError("Mã bài nộp không đúng định dạng (định dạng đúng: sub-...).");
      return;
    }
    stopTracking.current();
    manualRead.current?.abort();
    const controller = new AbortController();
    manualRead.current = controller;
    setTrackingError("");
    setBusy(true);
    autoScrollOnReceipt.current = true;
    try {
      const next = await getSubmission(lookup.trim(), token, controller.signal);
      if (!controller.signal.aborted) {
        setReceipt(next);
        const updated: StoredSubmission = {
          submissionId: next.submissionId,
          labId: next.labId,
          submittedAt: next.submittedAt,
          status: next.status,
          verdict: next.result?.verdict,
        };
        saveStoredSubmission(auth.session?.user.userId, updated);
        setSavedSubmissions(getStoredSubmissions(auth.session?.user.userId));
        setTrackingEpoch((value) => value + 1);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        report(error);
        setTrackingError(
          "Không tải được kết quả. Nhấn Tra cứu ngay để thử lại.",
        );
        if (
          error instanceof ApiError &&
          (error.status === 403 || error.status === 404)
        )
          setReceipt(null);
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <div className="submission-workspace">
      <header className="page-header">
        <span className="eyebrow">CỔNG NỘP BÀI THỰC HÀNH</span>
        <h1>Nộp bài mã nguồn C++17</h1>
        <p className="page-description">
          Nhập mã lab do Trợ giảng cung cấp, dán code hoặc tải file{" "}
          <code>.cpp</code> lên để chấm tự động qua Docker Sandbox.
        </p>
      </header>

      {/* Student Labs Overview */}
      <section className="form-card student-labs-section">
        <div className="card-top-bar">
          <div>
            <h2>Danh sách Bài Lab của bạn</h2>
            <p className="page-description">
              Theo dõi tình trạng nộp bài và xem kết quả trực tiếp không cần
              nhập mã tra cứu.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {loadingLabs && (
              <span className="review-muted">Đang tải danh sách bài lab…</span>
            )}
            <Link to="/submissions/history" className="btn btn-outline btn-sm">
              Lịch sử bài nộp
            </Link>
          </div>
        </div>

        {labs.length > 0 ? (
          <div className="student-labs-grid">
            {labs.map((item) => {
              const sub = savedSubmissions[item.labId];
              const isSelected = labId === item.labId;
              return (
                <div
                  key={item.labId}
                  className={`student-lab-card ${isSelected ? "selected" : ""}`}
                >
                  <div className="student-lab-header">
                    <div>
                      <h3 className="student-lab-title">{item.title}</h3>
                      <div className="student-lab-meta">
                        <span>
                          Lớp: <strong>{item.className}</strong>
                        </span>
                        <span>
                          Mã lab:{" "}
                          <code className="font-mono">{item.labId}</code>
                        </span>
                        <span>
                          Hạn nộp:{" "}
                          {new Date(item.deadline).toLocaleString("vi-VN")}
                        </span>
                      </div>
                    </div>
                    <div>
                      {sub ? (
                        <span
                          className={`submission-status-pill ${
                            sub.verdict === "AC"
                              ? "verdict-ac"
                              : sub.verdict === "WA" || sub.verdict === "CE"
                                ? "verdict-wa"
                                : sub.status === "completed"
                                  ? "submitted"
                                  : "queued"
                          }`}
                        >
                          {sub.verdict
                            ? `Đã nộp • ${sub.verdict}`
                            : sub.status === "completed"
                              ? "Đã nộp • Xong"
                              : "Đã nộp • Đang chấm"}
                        </span>
                      ) : (
                        <span className="submission-status-pill unsubmitted">
                          Chưa nộp bài
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="student-lab-footer">
                    {sub ? (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          autoScrollOnReceipt.current = true;
                          handleSelectLab(item.labId);
                        }}
                      >
                        {isSelected
                          ? "Đang xem kết quả"
                          : "Xem kết quả bài nộp"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          autoScrollOnReceipt.current = false;
                          handleSelectLab(item.labId);
                        }}
                      >
                        Nộp bài giải ngay
                      </button>
                    )}
                    <Link
                      to={`/labs/${encodeURIComponent(item.labId)}`}
                      className="catalog-muted"
                    >
                      Xem chi tiết đề →
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        ) : !loadingLabs ? (
          <p className="review-muted">
            Hiện chưa có bài lab nào đang mở trong các lớp bạn tham gia.
          </p>
        ) : null}
      </section>

      <div className="submission-grid">
        {/* Left column: Submit code */}
        <div className="submission-main">
          <form className="form-card submission-card" onSubmit={submit}>
            {savedSubmissions[labId] && (
              <div className="submission-history-banner">
                <div>
                  <strong>Bạn đã nộp bài cho lab này</strong> (
                  {new Date(savedSubmissions[labId].submittedAt).toLocaleString(
                    "vi-VN",
                  )}
                  ).
                  <br />
                  Mã bài nộp:{" "}
                  <code className="font-mono">
                    {savedSubmissions[labId].submissionId}
                  </code>
                  . Kết quả chấm tự động hiển thị bên cạnh.
                </div>
                <span className="badge-pill">Đã lưu tự động</span>
              </div>
            )}

            <div className="card-top-bar">
              <div className="editor-file-badge">
                <span className="file-icon">&lt;/&gt;</span>
                <span className="file-title">main.cpp</span>
                <span className="compiler-tag">g++ 12 • -std=c++17 -O2</span>
              </div>
              <button
                type="button"
                className="btn-link-action"
                onClick={() => setSource(SAMPLE_CODE)}
              >
                + Tải code mẫu
              </button>
            </div>

            <div className="form-group">
              <label htmlFor="submission-lab">Bài thực hành (Lab)</label>
              {labs.length > 0 && !manualLabInput ? (
                <select
                  id="submission-lab"
                  value={labId}
                  onChange={(event) => handleSelectLab(event.target.value)}
                  disabled={busy}
                  required
                >
                  <option value="">-- Chọn bài lab từ danh sách --</option>
                  {labs.map((l) => (
                    <option key={l.labId} value={l.labId}>
                      {l.title} ({l.className} • {l.labId})
                      {savedSubmissions[l.labId] ? " [Đã nộp]" : " [Chưa nộp]"}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="submission-lab"
                  className="font-mono"
                  value={labId}
                  onChange={(event) => {
                    setLabId(event.target.value);
                    setParams({ labId: event.target.value });
                  }}
                  placeholder="ví dụ: lab-example-01"
                  required
                  disabled={busy}
                />
              )}
              <div
                style={{
                  marginTop: "6px",
                  display: "flex",
                  gap: "12px",
                  fontSize: "0.8125rem",
                }}
              >
                <button
                  type="button"
                  className="btn-link-action"
                  onClick={() => setManualLabInput(!manualLabInput)}
                >
                  {manualLabInput
                    ? "← Chọn từ danh sách bài lab"
                    : "Tự nhập mã lab thủ công..."}
                </button>
                {/^lab-[a-z0-9][a-z0-9-]{0,59}$/.test(labId.trim()) && (
                  <Link to={`/labs/${encodeURIComponent(labId.trim())}`}>
                    Xem đề bài và ràng buộc →
                  </Link>
                )}
              </div>
            </div>

            <div className="file-upload-zone">
              <input
                id="submission-file"
                type="file"
                accept=".cpp,.cc,.cxx,.txt"
                onChange={upload}
                disabled={busy}
                className="hidden-file-input"
              />
              <label htmlFor="submission-file" className="file-upload-label">
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                <span>
                  Kéo thả file C++ vào đây hoặc{" "}
                  <strong>nhấn để chọn file</strong>
                </span>
                <span className="upload-hint">
                  Hỗ trợ .cpp, .cc, .cxx (Tối đa 64 KiB)
                </span>
              </label>
            </div>

            <div className="form-group">
              <div className="source-label-row">
                <label htmlFor="submission-source">
                  Trình soạn thảo mã nguồn
                </label>
                <span
                  className={`byte-counter ${bytes > 65536 ? "byte-overflow" : ""}`}
                >
                  {bytes.toLocaleString("vi-VN")} / 65.536 byte UTF-8
                </span>
              </div>
              <div className="editor-frame">
                <textarea
                  id="submission-source"
                  className="code-editor-area"
                  rows={15}
                  spellCheck={false}
                  placeholder="// Nhập hoặc dán toàn bộ mã nguồn bài giải C++ vào đây...&#10;#include <iostream>&#10;&#10;int main() {&#10;    std::cout << 42 << std::endl;&#10;    return 0;&#10;}"
                  value={source}
                  onChange={(event) => setSource(event.target.value)}
                  disabled={busy}
                  required
                />
              </div>
            </div>

            <div className="submission-notice-box">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
              <p>
                Mã nguồn sẽ được biên dịch và chạy trong Docker Sandbox cô lập.
                Hệ thống tự động loại bỏ thông tin cá nhân và chú thích trước
                khi chuyển cho mô hình AI kiểm tra ràng buộc thuật toán.
              </p>
            </div>

            {error && (
              <div className="auth-alert error" role="alert">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span>{error}</span>
              </div>
            )}

            <button
              className="btn btn-primary btn-lg btn-block"
              type="submit"
              disabled={busy || !source.trim() || bytes > 65_536}
            >
              {busy ? (
                <>
                  <span className="spinner" />
                  <span>Đang gửi mã nguồn lên hệ thống…</span>
                </>
              ) : (
                <>
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <polyline points="16 18 22 12 16 6" />
                    <polyline points="8 6 2 12 8 18" />
                  </svg>
                  <span>Nộp bài chấm Sandbox</span>
                </>
              )}
            </button>
            {receipt && (
              <button
                type="button"
                className="btn btn-outline btn-block"
                onClick={revealReceipt}
              >
                Xem biên nhận và kết quả
              </button>
            )}
          </form>
        </div>

        {/* Right column: Status & Lookup */}
        <div className="submission-sidebar">
          {receipt ? (
            <div
              className="form-card receipt-card"
              role="status"
              aria-label="Biên nhận bài nộp"
              ref={receiptPanel}
              tabIndex={-1}
            >
              <div className="receipt-header">
                <span className="receipt-badge">BIÊN NHẬN BÀI NỘP</span>
                <span
                  className={`status-pill ${statuses[receipt.status]?.class ?? ""}`}
                >
                  {statuses[receipt.status]?.label ?? receipt.status}
                </span>
              </div>

              <div className="receipt-details">
                <div className="receipt-item">
                  <span className="receipt-label">Mã bài nộp:</span>
                  <span className="receipt-value font-mono selectable">
                    {receipt.submissionId}
                  </span>
                </div>
                <div className="receipt-item">
                  <span className="receipt-label">Mã bài lab:</span>
                  <span className="receipt-value font-mono">
                    {receipt.labId}
                  </span>
                </div>
                <div className="receipt-item">
                  <span className="receipt-label">Thời điểm nhận:</span>
                  <span className="receipt-value">
                    {new Date(receipt.submittedAt).toLocaleString("vi-VN")}
                  </span>
                </div>
              </div>

              <div className="receipt-tip">
                <p>
                  ✓ Hệ thống đã <strong>tự động lưu bài nộp</strong> này vào tài
                  khoản của bạn. Lần tới khi bạn mở bài lab này, kết quả sẽ tự
                  động hiển thị mà không cần tra cứu lại bằng mã.
                </p>
              </div>
              {receipt.result && <SubmissionResult result={receipt.result} />}
              {(receipt.status === "queued" || receipt.status === "running") &&
                !trackingError && (
                  <p className="submission-tracking">
                    Tự động cập nhật mỗi 2 giây. Không cần nộp lại bài.
                  </p>
                )}
              {receipt.status === "failed" && (
                <p className="submission-failure">
                  Quá trình chấm gặp lỗi hệ thống. Đây không phải verdict bài
                  làm. Hãy liên hệ TA và cung cấp mã bài nộp.
                </p>
              )}
            </div>
          ) : (
            <div className="form-card receipt-placeholder">
              <div className="ph-icon">
                <svg
                  width="36"
                  height="36"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                >
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="16" y1="13" x2="8" y2="13" />
                  <line x1="16" y1="17" x2="8" y2="17" />
                  <polyline points="10 9 9 9 8 9" />
                </svg>
              </div>
              <h3>Biên nhận nộp bài</h3>
              <p>
                Sau khi nộp thành công, thông tin mã bài và trạng thái chấm sẽ
                xuất hiện tại đây.
              </p>
            </div>
          )}

          {/* Lookup submission */}
          {trackingError && (
            <p className="submission-tracking-error" role="alert">
              {trackingError}
            </p>
          )}
          <form className="form-card lookup-card" onSubmit={refresh}>
            <h3>Tra cứu trạng thái bài nộp</h3>
            <p className="lookup-desc">
              Kiểm tra kết quả chạy của một bài nộp đã gửi trước đó.
            </p>
            <div className="form-group">
              <label htmlFor="submission-lookup">Mã bài nộp cần xem</label>
              <input
                id="submission-lookup"
                className="font-mono"
                value={lookup}
                onChange={(event) => setLookup(event.target.value)}
                placeholder="Nhập mã: sub-..."
                required
                disabled={busy}
              />
            </div>
            <button
              className="btn btn-outline btn-block"
              type="submit"
              disabled={busy || !lookup.trim()}
            >
              Tra cứu ngay
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
