import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";
import { useMutationCreateLab } from "../../../hooks";
import type { CreatedLab } from "../types";

function localTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

export function LabsPage() {
  const auth = useAuth();
  const [params] = useSearchParams();
  const [classId, setClassId] = useState(params.get("classId") ?? "");
  const [title, setTitle] = useState("");
  const [statement, setStatement] = useState("");
  const [opensAt, setOpensAt] = useState(() => localTime(new Date()));
  const [deadline, setDeadline] = useState(() =>
    localTime(new Date(Date.now() + 24 * 60 * 60_000)),
  );
  const [constraints, setConstraints] = useState([{ text: "", deduction: 3 }]);
  const [tests, setTests] = useState([{ input: "", expectedOutput: "" }]);
  const [maxScore, setMaxScore] = useState(10);
  const [cpu, setCpu] = useState(1);
  const [memory, setMemory] = useState(256);
  const createLabMutation = useMutationCreateLab();
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedLab | null>(null);
  const busy = createLabMutation.isPending;

  const session = auth.session;
  const selectedClass = classId || session?.user.classIds[0] || "";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setError("");

    if ([...title.trim()].length > 200) {
      setError("Tên bài lab không được vượt quá 200 ký tự.");
      return;
    }
    if (
      Date.parse(deadline) <= Date.now() ||
      Date.parse(deadline) <= Date.parse(opensAt)
    ) {
      setError(
        "Hạn nộp bài phải sau thời gian mở nhận bài và sau thời điểm hiện tại.",
      );
      return;
    }
    try {
      const result = await createLabMutation.mutateAsync({
        classId: selectedClass,
        body: {
          title,
          statement,
          opensAt: new Date(opensAt).toISOString(),
          deadline: new Date(deadline).toISOString(),
          maxScore,
          constraints,
          tests,
          limits: { cpuTimeSeconds: cpu, memoryLimitMb: memory },
        },
      });
      setCreated(result);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Không thể tạo bài lab. Vui lòng kiểm tra lại thông tin.",
      );
    }
  }

  const header = (
    <header className="page-header">
      <span className="eyebrow">LeeTKOB / Bài lab</span>
      <h1>Tạo bài thực hành mới</h1>
      <p className="page-description">
        Thiết lập cấu hình bài lab, bộ test case chấm tự động và các ràng buộc
        mã nguồn trước khi sinh viên nộp bài.
      </p>
    </header>
  );

  if (!session) {
    return (
      <div className="labs-container">
        {header}
        <section className="notice-banner warning">
          <div className="notice-icon">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div className="notice-content">
            <div className="notice-title">Yêu cầu quyền Trợ giảng</div>
            <p>
              Bạn cần đăng nhập bằng tài khoản Trợ giảng để có quyền tạo và cấu
              hình bài lab.
            </p>
            <div className="notice-action">
              <Link to="/login" className="btn btn-primary btn-sm">
                Đến trang đăng nhập →
              </Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (session.user.role !== "ta") {
    return (
      <div className="labs-container">
        {header}
        <section className="notice-banner warning">
          <div className="notice-icon">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
            </svg>
          </div>
          <div className="notice-content">
            <div className="notice-title">Không đủ quyền hạn</div>
            <p>
              Chức năng tạo bài lab chỉ dành cho tài khoản có vai trò{" "}
              <strong>Trợ giảng</strong>. Vai trò hiện tại của bạn là:{" "}
              <span className="badge-pill">{session.user.role}</span>.
            </p>
          </div>
        </section>
      </div>
    );
  }

  if (!session.user.classIds.length) {
    return (
      <div className="labs-container">
        {header}
        <section className="notice-banner warning">
          <div className="notice-icon">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>
          <div className="notice-content">
            <div className="notice-title">Chưa được phân công lớp</div>
            <p>
              Tài khoản TA của bạn hiện chưa được phân công vào lớp học nào. Vui
              lòng liên hệ Quản trị viên hệ thống.
            </p>
          </div>
        </section>
      </div>
    );
  }

  if (created) {
    return (
      <div className="labs-container">
        {header}
        <section className="form-panel success-panel" role="status">
          <div className="success-header">
            <div className="success-icon-badge">
              <svg
                width="32"
                height="32"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <path d="M20 6L9 17l-5-5" />
              </svg>
            </div>
            <div>
              <span className="eyebrow text-success">Khởi tạo thành công</span>
              <h2>{created.title}</h2>
            </div>
          </div>

          <div className="success-meta-grid">
            <div className="meta-box">
              <span className="meta-label">Mã Lớp Học</span>
              <span className="meta-value font-mono">{created.classId}</span>
            </div>
            <div className="meta-box">
              <span className="meta-label">Mã Lab (Hệ thống)</span>
              <span className="meta-value font-mono">{created.labId}</span>
            </div>
            <div className="meta-box">
              <span className="meta-label">Thang điểm tối đa</span>
              <span className="meta-value">{created.maxScore} điểm</span>
            </div>
            <div className="meta-box">
              <span className="meta-label">Số lượng Ràng buộc</span>
              <span className="meta-value">
                {created.constraints.length} ràng buộc
              </span>
            </div>
            <div className="meta-box">
              <span className="meta-label">Số bộ Test Case</span>
              <span className="meta-value">
                {created.testCount} bộ test riêng tư
              </span>
            </div>
            <div className="meta-box">
              <span className="meta-label">Giới hạn Chạy</span>
              <span className="meta-value">
                {created.limits.cpuTimeSeconds}s CPU /{" "}
                {created.limits.memoryLimitMb}MB RAM
              </span>
            </div>
            <div className="meta-box">
              <span className="meta-label">Hạn chót Nộp bài</span>
              <span className="meta-value">
                {new Date(created.deadline).toLocaleString("vi-VN")}
              </span>
            </div>
          </div>

          <p>
            Chia sẻ liên kết này cho sinh viên trong lớp:{" "}
            <Link to={`/labs/${encodeURIComponent(created.labId)}`}>
              Xem đề bài và thông tin lab
            </Link>
          </p>
          <div className="success-footer-note">
            <Link to={`/reviews/${encodeURIComponent(created.labId)}`}>
              Mở hàng chờ TA của lab này
            </Link>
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
            <span>
              Bài lab đã được lưu an toàn trong cơ sở dữ liệu. Điểm và verdict
              sẽ được bảo mật cho đến khi TA duyệt công bố.
            </span>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setCreated(null);
              setTitle("");
              setStatement("");
            }}
          >
            + Tiếp tục tạo bài lab khác
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="labs-container">
      {header}

      <form onSubmit={submit} className="lab-form">
        {/* Step 1: Thông tin chung */}
        <div className="form-card">
          <div className="card-section-header">
            <span className="step-badge">1</span>
            <div>
              <h2>Thông tin bài lab</h2>
              <p>Lớp học phụ trách, tên đề bài và thời gian mở nộp bài.</p>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="lab-class">Lớp học áp dụng</label>
            <select
              id="lab-class"
              value={selectedClass}
              onChange={(e) => setClassId(e.target.value)}
              disabled={busy}
            >
              {session.user.classIds.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="lab-title">Tên bài lab</label>
            <input
              id="lab-title"
              placeholder="ví dụ: Bài 01 - Sắp xếp mảng và tìm kiếm nhị phân"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              maxLength={200}
              disabled={busy}
            />
          </div>

          <div className="form-group">
            <label htmlFor="lab-statement">Nội dung đề bài</label>
            <textarea
              id="lab-statement"
              rows={12}
              className="min-h-[260px]"
              placeholder="Mô tả yêu cầu bài toán, định dạng đầu vào/đầu ra, các lưu ý thuật toán..."
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              required
              maxLength={65536}
              disabled={busy}
            />
          </div>

          <div className="form-group">
            <label htmlFor="lab-max-score">
              Thang điểm tối đa (1 – 100 điểm)
            </label>
            <input
              id="lab-max-score"
              type="number"
              min={1}
              max={100}
              step="0.5"
              value={maxScore}
              onChange={(e) => setMaxScore(Number(e.target.value))}
              required
              disabled={busy}
            />
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label htmlFor="lab-opens">
                Thời điểm mở nhận bài (UTC/Giờ hệ thống)
              </label>
              <input
                id="lab-opens"
                type="datetime-local"
                value={opensAt}
                onChange={(e) => setOpensAt(e.target.value)}
                required
                disabled={busy}
              />
            </div>
            <div className="form-group">
              <label htmlFor="lab-deadline">Hạn chót nộp bài (Deadline)</label>
              <input
                id="lab-deadline"
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                required
                disabled={busy}
              />
            </div>
          </div>
        </div>

        {/* Step 2: Ràng buộc mã nguồn */}
        <div className="form-card">
          <div className="card-section-header">
            <span className="step-badge">2</span>
            <div>
              <h2>Ràng buộc & Mức trừ điểm</h2>
              <p>
                Mỗi ràng buộc vi phạm sẽ bị trừ một khoản điểm cụ thể (thang
                điểm 10).
              </p>
            </div>
          </div>

          <div className="constraint-list">
            {constraints.map((constraint, index) => (
              <div className="dynamic-row-box" key={index}>
                <div className="row-box-header">
                  <span className="tag-constraint-id">
                    Ràng buộc C{index + 1}
                  </span>
                  {constraints.length > 1 && (
                    <button
                      className="btn-text-danger"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setConstraints(
                          constraints.filter((_, i) => i !== index),
                        )
                      }
                    >
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                      <span>Xóa C{index + 1}</span>
                    </button>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor={`constraint-${index}`}>
                    Nội dung quy tắc ràng buộc
                  </label>
                  <textarea
                    id={`constraint-${index}`}
                    rows={2}
                    placeholder="ví dụ: Không sử dụng thư viện `std::sort`. Viết thuật toán Merge Sort thủ công."
                    required
                    value={constraint.text}
                    onChange={(e) =>
                      setConstraints(
                        constraints.map((c, i) =>
                          i === index ? { ...c, text: e.target.value } : c,
                        ),
                      )
                    }
                    disabled={busy}
                  />
                </div>

                <div className="form-group inline-deduction">
                  <label htmlFor={`deduction-${index}`}>
                    Mức trừ điểm (0.00 - 10.00):
                  </label>
                  <input
                    id={`deduction-${index}`}
                    type="number"
                    min={0}
                    max={10}
                    step="0.01"
                    required
                    value={constraint.deduction}
                    onChange={(e) =>
                      setConstraints(
                        constraints.map((c, i) =>
                          i === index
                            ? { ...c, deduction: Number(e.target.value) }
                            : c,
                        ),
                      )
                    }
                    disabled={busy}
                  />
                  <span className="deduction-unit">điểm</span>
                </div>
              </div>
            ))}
          </div>

          <button
            className="btn btn-outline btn-sm"
            type="button"
            disabled={busy || constraints.length >= 50}
            onClick={() =>
              setConstraints([...constraints, { text: "", deduction: 1 }])
            }
          >
            + Thêm ràng buộc C{constraints.length + 1}
          </button>
        </div>

        {/* Step 3: Test cases */}
        <div className="form-card">
          <div className="card-section-header">
            <span className="step-badge">3</span>
            <div>
              <h2>Bộ Test Case Riêng Tư</h2>
              <p>
                Dữ liệu kiểm thử ẩn dùng để chấm điểm tự động trong sandbox (tối
                đa 2 MiB tổng cộng).
              </p>
            </div>
          </div>

          <div className="test-list">
            {tests.map((testCase, index) => (
              <div className="dynamic-row-box" key={index}>
                <div className="row-box-header">
                  <span className="tag-test-id">Bộ Test #{index + 1}</span>
                  {tests.length > 1 && (
                    <button
                      className="btn-text-danger"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setTests(tests.filter((_, i) => i !== index))
                      }
                    >
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                      <span>Xóa Test #{index + 1}</span>
                    </button>
                  )}
                </div>

                <div className="form-grid-2">
                  <div className="form-group">
                    <label htmlFor={`test-input-${index}`}>
                      Dữ liệu đầu vào (Input)
                    </label>
                    <textarea
                      className="code-editor-area"
                      id={`test-input-${index}`}
                      rows={4}
                      placeholder="5&#10;4 2 5 1 3"
                      value={testCase.input}
                      onChange={(e) =>
                        setTests(
                          tests.map((t, i) =>
                            i === index ? { ...t, input: e.target.value } : t,
                          ),
                        )
                      }
                      disabled={busy}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor={`test-output-${index}`}>
                      Đầu ra mong đợi (Expected Output)
                    </label>
                    <textarea
                      className="code-editor-area"
                      id={`test-output-${index}`}
                      rows={4}
                      placeholder="1 2 3 4 5"
                      value={testCase.expectedOutput}
                      onChange={(e) =>
                        setTests(
                          tests.map((t, i) =>
                            i === index
                              ? { ...t, expectedOutput: e.target.value }
                              : t,
                          ),
                        )
                      }
                      disabled={busy}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <button
            className="btn btn-outline btn-sm"
            type="button"
            disabled={busy || tests.length >= 100}
            onClick={() =>
              setTests([...tests, { input: "", expectedOutput: "" }])
            }
          >
            + Thêm bộ test #{tests.length + 1}
          </button>
        </div>

        {/* Step 4: Giới hạn thực thi */}
        <div className="form-card">
          <div className="card-section-header">
            <span className="step-badge">4</span>
            <div>
              <h2>Giới hạn thực thi Sandbox</h2>
              <p>
                Cấu hình tài nguyên tối đa cho mỗi tiến trình chạy test case
                C++.
              </p>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label htmlFor="lab-cpu">Thời gian CPU tối đa (1–5 giây)</label>
              <input
                id="lab-cpu"
                type="number"
                min={1}
                max={5}
                step={1}
                required
                value={cpu}
                onChange={(e) => setCpu(Number(e.target.value))}
                disabled={busy}
              />
              <span className="field-hint">
                Mặc định: 1 giây cho mỗi test case.
              </span>
            </div>
            <div className="form-group">
              <label htmlFor="lab-memory">
                Giới hạn Bộ nhớ RAM (64–512 MB)
              </label>
              <input
                id="lab-memory"
                type="number"
                min={64}
                max={512}
                step={1}
                required
                value={memory}
                onChange={(e) => setMemory(Number(e.target.value))}
                disabled={busy}
              />
              <span className="field-hint">
                Mặc định: 256 MB (bao gồm swap).
              </span>
            </div>
          </div>
        </div>

        {/* Error notification */}
        {error && (
          <div className="auth-alert error" role="alert">
            <svg
              width="20"
              height="20"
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

        {/* Actions bar */}
        <div className="form-submit-bar">
          <button
            type="submit"
            className="btn btn-primary btn-lg"
            disabled={busy}
          >
            {busy ? (
              <>
                <span className="spinner" />
                <span>Đang lưu bài lab vào Database…</span>
              </>
            ) : (
              <>
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                  <polyline points="17 21 17 13 7 13 7 21" />
                  <polyline points="7 3 7 8 15 8" />
                </svg>
                <span>Xác nhận & Khởi tạo bài Lab</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
