import { useState, type FormEvent, type ChangeEvent } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";
import { ApiError } from "../../../lib/api-client";
import { getSubmission, submitCode } from "../api";
import type { SubmissionReceipt } from "../types";

const statuses = {
  queued: "Đang chờ chấm",
  running: "Đang xử lý",
  completed: "Đã xử lý",
  failed: "Xử lý thất bại",
};

export function SubmissionsPage() {
  const { session } = useAuth();
  const location = useLocation();
  if (!session)
    return (
      <section className="form-card">
        <h1>Nộp bài C++17</h1>
        <p>Đăng nhập bằng tài khoản sinh viên để nộp bài.</p>
        <Link
          to="/login"
          state={{ returnTo: location.pathname + location.search }}
          className="btn btn-primary"
        >
          Đăng nhập
        </Link>
      </section>
    );
  if (session.user.role !== "student")
    return (
      <section className="form-card">
        <h1>Nộp bài C++17</h1>
        <p>
          Chức năng này dành cho sinh viên. TA chia sẻ mã lab hoặc liên kết nộp
          bài sau khi tạo lab.
        </p>
      </section>
    );
  return <SubmissionForm key={session.token} token={session.token} />;
}

function SubmissionForm({ token }: { token: string }) {
  const auth = useAuth();
  const [params] = useSearchParams();
  const [labId, setLabId] = useState(params.get("labId") ?? "");
  const [source, setSource] = useState("");
  const [lookup, setLookup] = useState("");
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const bytes = new TextEncoder().encode(source).byteLength;

  function report(error: unknown, submitting = false) {
    if (error instanceof ApiError) {
      if (error.status === 401) auth.clear();
      const message =
        error.status === 409
          ? "Lab chưa mở nhận bài hoặc đã hết hạn nộp."
          : error.status === 404
            ? "Không tìm thấy lab hoặc bài nộp bạn được phép xem."
            : error.status === 400 || error.status === 413
              ? "Kiểm tra mã lab, mã bài và mã nguồn UTF-8 tối đa 64 KiB."
              : error.message;
      setError(message);
    } else
      setError(
        submitting
          ? "Chưa xác nhận được máy chủ đã nhận bài. Không tự động gửi lại; giữ nguyên code và kiểm tra kết nối trước khi quyết định nộp lại."
          : "Không thể tải trạng thái. Vui lòng thử lại.",
      );
  }
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    if (file.size > 65_536) {
      setError("File không được vượt quá 64 KiB.");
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
      setError("File phải là mã nguồn UTF-8 không chứa ký tự NUL.");
    } finally {
      setBusy(false);
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!/^lab-[a-z0-9][a-z0-9-]{0,59}$/.test(labId.trim())) {
      setError("Mã lab không hợp lệ.");
      return;
    }
    if (
      !source.trim() ||
      bytes > 65_536 ||
      /[\uD800-\uDFFF]/u.test(source) ||
      source.includes("\0")
    ) {
      setError(
        "Mã nguồn phải là UTF-8 không rỗng, tối đa 64 KiB và không chứa NUL.",
      );
      return;
    }
    setBusy(true);
    try {
      const result = await submitCode(labId.trim(), source, token);
      setReceipt(result);
      setLookup(result.submissionId);
    } catch (error) {
      report(error, true);
    } finally {
      setBusy(false);
    }
  }
  async function refresh(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!/^sub-[a-f0-9]{32}$/.test(lookup.trim())) {
      setError("Mã bài nộp không hợp lệ.");
      return;
    }
    setBusy(true);
    try {
      setReceipt(await getSubmission(lookup.trim(), token));
    } catch (error) {
      report(error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="labs-container">
      <header className="page-header">
        <span className="eyebrow">Sinh viên</span>
        <h1>Nộp bài C++17</h1>
        <p>
          Dùng mã lab hoặc liên kết do TA cung cấp. Mỗi lần nộp thành công là
          một bài nộp mới.
        </p>
      </header>
      <form className="form-card" onSubmit={submit}>
        <div className="form-group">
          <label htmlFor="submission-lab">Mã lab</label>
          <input
            id="submission-lab"
            value={labId}
            onChange={(event) => setLabId(event.target.value)}
            placeholder="lab-…"
            required
            disabled={busy}
          />
        </div>
        <div className="form-group">
          <label htmlFor="submission-file">
            Chọn file C++ UTF-8 (tùy chọn)
          </label>
          <input
            id="submission-file"
            type="file"
            accept=".cpp,.cc,.cxx,.txt"
            onChange={upload}
            disabled={busy}
          />
        </div>
        <div className="form-group">
          <label htmlFor="submission-source">Mã nguồn C++17</label>
          <textarea
            id="submission-source"
            className="code-editor-area"
            rows={16}
            spellCheck={false}
            value={source}
            onChange={(event) => setSource(event.target.value)}
            disabled={busy}
            required
          />
          <span className="field-hint">
            {bytes.toLocaleString("vi-VN")} / 65.536 byte UTF-8
          </span>
        </div>
        <p className="field-hint">
          Bài Accepted sẽ được soát ràng buộc bằng luật cứng và mô hình. Bình
          luận và thông tin định danh được loại bỏ trước khi gửi mô hình. Khoản
          trừ chỉ được công bố sau khi TA duyệt. Bài cuối cùng trước hạn được
          tính, kể cả khi không Accepted.
        </p>
        <button
          className="btn btn-primary"
          type="submit"
          disabled={busy || !source.trim() || bytes > 65_536}
        >
          {busy ? "Đang xử lý…" : "Nộp bài"}
        </button>
      </form>
      {error && (
        <div className="auth-alert error" role="alert">
          {error}
        </div>
      )}
      {receipt && (
        <section
          className="form-card"
          role="status"
          aria-label="Biên nhận bài nộp"
        >
          <h2>{statuses[receipt.status]}</h2>
          <dl className="submission-receipt">
            <dt>Mã bài nộp</dt>
            <dd>{receipt.submissionId}</dd>
            <dt>Mã lab</dt>
            <dd>{receipt.labId}</dd>
            <dt>Thời điểm nhận</dt>
            <dd>{new Date(receipt.submittedAt).toLocaleString("vi-VN")}</dd>
          </dl>
          <p>
            Giữ mã bài nộp để tra cứu lại. Trạng thái xử lý không phải kết quả
            chấm hay điểm số.
          </p>
        </section>
      )}
      <form className="form-card" onSubmit={refresh}>
        <h2>Tra cứu bài đã nộp</h2>
        <div className="form-group">
          <label htmlFor="submission-lookup">Mã bài nộp của bạn</label>
          <input
            id="submission-lookup"
            value={lookup}
            onChange={(event) => setLookup(event.target.value)}
            placeholder="sub-…"
            required
            disabled={busy}
          />
        </div>
        <button
          className="btn btn-outline"
          type="submit"
          disabled={busy || !lookup.trim()}
        >
          Tải trạng thái
        </button>
      </form>
    </div>
  );
}
