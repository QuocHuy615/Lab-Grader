import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";
import { ApiError } from "../../../lib/api-client";
import { createLab } from "../api";
import type { CreatedLab } from "../types";

function localTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

export function LabsPage() {
  const auth = useAuth();
  const [classId, setClassId] = useState("");
  const [title, setTitle] = useState("");
  const [statement, setStatement] = useState("");
  const [opensAt, setOpensAt] = useState(() => localTime(new Date()));
  const [deadline, setDeadline] = useState(() =>
    localTime(new Date(Date.now() + 24 * 60 * 60_000)),
  );
  const [constraints, setConstraints] = useState([{ text: "", deduction: 3 }]);
  const [tests, setTests] = useState([{ input: "", expectedOutput: "" }]);
  const [cpu, setCpu] = useState(1);
  const [memory, setMemory] = useState(256);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedLab | null>(null);
  const session = auth.session;
  const selectedClass = classId || session?.user.classIds[0] || "";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setError("");
    if ([...title.trim()].length > 200) {
      setError("Tên lab tối đa 200 ký tự.");
      return;
    }
    if (
      Date.parse(deadline) <= Date.now() ||
      Date.parse(deadline) <= Date.parse(opensAt)
    ) {
      setError("Hạn nộp phải sau thời gian mở và thời điểm hiện tại.");
      return;
    }
    setBusy(true);
    try {
      const result = await createLab(
        selectedClass,
        {
          title,
          statement,
          opensAt: new Date(opensAt).toISOString(),
          deadline: new Date(deadline).toISOString(),
          constraints,
          tests,
          limits: { cpuTimeSeconds: cpu, memoryLimitMb: memory },
        },
        session.token,
      );
      setCreated(result);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) auth.clear();
      setError(
        failure instanceof Error
          ? failure.message
          : "Không thể tạo lab. Vui lòng thử lại.",
      );
    } finally {
      setBusy(false);
    }
  }
  const header = (
    <header className="page-header">
      <span className="eyebrow">LeeTKOB / Bài lab</span>
      <h1>Tạo bài lab</h1>
      <p>Đặt đề bài, bộ test và mức trừ rõ ràng trước khi nhận bài.</p>
    </header>
  );
  if (!session)
    return (
      <>
        {header}
        <section className="notice">
          <p>Bạn cần đăng nhập bằng tài khoản TA để tạo lab.</p>
          <Link to="/login">Đăng nhập</Link>
        </section>
      </>
    );
  if (session.user.role !== "ta")
    return (
      <>
        {header}
        <section className="notice">
          <p>
            Chức năng tạo lab dành cho TA được phân công phụ trách lớp. Vai trò
            hiện tại: {session.user.role}.
          </p>
        </section>
      </>
    );
  if (!session.user.classIds.length)
    return (
      <>
        {header}
        <section className="notice">
          <p>Bạn chưa được phân công vào lớp nào. Liên hệ quản trị viên.</p>
        </section>
      </>
    );
  if (created)
    return (
      <>
        {header}
        <section className="form-panel success-panel" role="status">
          <span className="eyebrow">Đã lưu thành công</span>
          <h2>{created.title}</h2>
          <dl>
            <dt>Lớp</dt>
            <dd>{created.classId}</dd>
            <dt>Mã lab</dt>
            <dd>{created.labId}</dd>
            <dt>Ràng buộc / Bộ test</dt>
            <dd>
              {created.constraints.length} / {created.testCount}
            </dd>
            <dt>Hạn nộp</dt>
            <dd>{new Date(created.deadline).toLocaleString("vi-VN")}</dd>
          </dl>
          <p>Lab đã được lưu. Chưa có điểm nào được công bố.</p>
          <button
            type="button"
            onClick={() => {
              setCreated(null);
              setTitle("");
              setStatement("");
            }}
          >
            Tạo lab khác
          </button>
        </section>
      </>
    );
  return (
    <>
      {header}
      <form onSubmit={submit} className="lab-form">
        <fieldset className="form-panel" disabled={busy}>
          <legend>Thông tin bài lab</legend>
          <label htmlFor="lab-class">Lớp phụ trách</label>
          <select
            id="lab-class"
            value={selectedClass}
            onChange={(e) => setClassId(e.target.value)}
          >
            {session.user.classIds.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
          <label htmlFor="lab-title">Tên lab</label>
          <input
            id="lab-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={400}
          />
          <label htmlFor="lab-statement">Đề bài</label>
          <textarea
            id="lab-statement"
            rows={6}
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
            required
            maxLength={131072}
          />
          <div className="form-columns">
            <div>
              <label htmlFor="lab-opens">Mở nhận bài</label>
              <input
                id="lab-opens"
                type="datetime-local"
                value={opensAt}
                onChange={(e) => setOpensAt(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="lab-deadline">Hạn nộp</label>
              <input
                id="lab-deadline"
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                required
              />
            </div>
          </div>
        </fieldset>
        <fieldset className="form-panel" disabled={busy}>
          <legend>Ràng buộc và mức trừ</legend>
          <p className="form-hint">
            Mức trừ trên thang 10, áp dụng một lần cho mỗi ràng buộc vi phạm.
          </p>
          {constraints.map((constraint, index) => (
            <div className="repeat-row" key={index}>
              <label htmlFor={`constraint-${index}`}>
                Ràng buộc C{index + 1}
              </label>
              <textarea
                id={`constraint-${index}`}
                rows={2}
                required
                value={constraint.text}
                onChange={(e) =>
                  setConstraints(
                    constraints.map((c, i) =>
                      i === index ? { ...c, text: e.target.value } : c,
                    ),
                  )
                }
              />
              <div className="form-columns">
                <div>
                  <label htmlFor={`deduction-${index}`}>Mức trừ</label>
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
                  />
                </div>
                <button
                  className="secondary-button"
                  type="button"
                  disabled={constraints.length === 1}
                  onClick={() =>
                    setConstraints(constraints.filter((_, i) => i !== index))
                  }
                >
                  Xóa ràng buộc C{index + 1}
                </button>
              </div>
            </div>
          ))}
          <button
            className="secondary-button"
            type="button"
            disabled={constraints.length >= 50}
            onClick={() =>
              setConstraints([...constraints, { text: "", deduction: 1 }])
            }
          >
            Thêm ràng buộc
          </button>
        </fieldset>
        <fieldset className="form-panel" disabled={busy}>
          <legend>Bộ test riêng tư</legend>
          <p className="form-hint">
            Tối đa 1 MiB cho mỗi input hoặc output; tổng dữ liệu tối đa 2 MiB.
          </p>
          {tests.map((testCase, index) => (
            <div className="repeat-row" key={index}>
              <h3>Test {index + 1}</h3>
              <div className="form-columns">
                <div>
                  <label htmlFor={`test-input-${index}`}>
                    Input test {index + 1}
                  </label>
                  <textarea
                    className="code-input"
                    id={`test-input-${index}`}
                    rows={4}
                    value={testCase.input}
                    onChange={(e) =>
                      setTests(
                        tests.map((t, i) =>
                          i === index ? { ...t, input: e.target.value } : t,
                        ),
                      )
                    }
                  />
                </div>
                <div>
                  <label htmlFor={`test-output-${index}`}>
                    Output mong đợi test {index + 1}
                  </label>
                  <textarea
                    className="code-input"
                    id={`test-output-${index}`}
                    rows={4}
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
                  />
                </div>
              </div>
              <button
                className="secondary-button"
                type="button"
                disabled={tests.length === 1}
                onClick={() => setTests(tests.filter((_, i) => i !== index))}
              >
                Xóa test {index + 1}
              </button>
            </div>
          ))}
          <button
            className="secondary-button"
            type="button"
            disabled={tests.length >= 100}
            onClick={() =>
              setTests([...tests, { input: "", expectedOutput: "" }])
            }
          >
            Thêm test
          </button>
        </fieldset>
        <fieldset className="form-panel" disabled={busy}>
          <legend>Giới hạn chạy</legend>
          <div className="form-columns">
            <div>
              <label htmlFor="lab-cpu">CPU mỗi test (giây)</label>
              <input
                id="lab-cpu"
                type="number"
                min={1}
                max={5}
                step={1}
                required
                value={cpu}
                onChange={(e) => setCpu(Number(e.target.value))}
              />
            </div>
            <div>
              <label htmlFor="lab-memory">Bộ nhớ (MB)</label>
              <input
                id="lab-memory"
                type="number"
                min={64}
                max={512}
                step={1}
                required
                value={memory}
                onChange={(e) => setMemory(Number(e.target.value))}
              />
            </div>
          </div>
        </fieldset>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy}>
          {busy ? "Đang lưu lab…" : "Tạo lab"}
        </button>
      </form>
    </>
  );
}
