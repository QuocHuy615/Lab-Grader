import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthProvider";
import { ApiError } from "../../lib/api-client";
import {
  MoreButton,
  ReadState,
  useCatalogList,
  dateTime,
} from "../catalog/CatalogUi";
import { addClassStudent } from "./api";
import type { ClassStudent } from "./types";
import "./students.css";

export function ClassStudents({
  classId,
  token,
  onMembershipChange,
}: {
  classId: string;
  token: string;
  onMembershipChange: () => void;
}) {
  const auth = useAuth();
  const list = useCatalogList<ClassStudent>(
    `/classes/${encodeURIComponent(classId)}/students`,
    token,
  );
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [denied, setDenied] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const canManage =
    !denied && list.errorStatus !== 403 && list.errorStatus !== 404;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !canManage || list.loading) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await addClassStudent(
        classId,
        email.trim(),
        token,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setSuccess(
        result.added
          ? `Đã thêm ${result.student.email} vào lớp.`
          : `${result.student.email} đã có trong lớp. Không thêm trùng.`,
      );
      setEmail("");
      list.refresh();
      onMembershipChange();
    } catch (failure: unknown) {
      if (controller.signal.aborted) return;
      if (failure instanceof ApiError) {
        if (failure.status === 401) {
          auth.clear();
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
      } else
        setError(
          "Chưa xác nhận được kết quả thêm sinh viên. Hãy kiểm tra kết nối và danh sách trước khi thử lại.",
        );
      list.refresh();
    } finally {
      if (pending.current === controller) pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <section
      className="form-card catalog-card class-students"
      aria-label="Danh sách sinh viên"
    >
      <h2>Danh sách sinh viên</h2>
      <p className="catalog-muted">
        Thêm tài khoản sinh viên đã tồn tại bằng email. Sinh viên trong lớp được
        xem và nộp các lab đã mở của lớp.
      </p>
      <ReadState {...list} />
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
              className="btn btn-primary"
              disabled={busy || list.loading || !email.trim()}
            >
              {busy ? "Đang thêm…" : "Thêm sinh viên"}
            </button>
          </form>
          {success && (
            <p className="class-student-success" role="status">
              {success}
            </p>
          )}
          {!list.loading && !list.error && !list.items.length && (
            <p>Lớp chưa có sinh viên.</p>
          )}
          {!!list.items.length && (
            <>
              <p className="catalog-muted">
                Đã tải {list.items.length} sinh viên
              </p>
              <table className="class-roster-table">
                <caption>Sinh viên trong lớp</caption>
                <thead>
                  <tr>
                    <th scope="col">Email</th>
                    <th scope="col">Ngày vào lớp</th>
                  </tr>
                </thead>
                <tbody>
                  {list.items.map((student) => (
                    <tr key={student.userId}>
                      <td>{student.email}</td>
                      <td>{dateTime(student.joinedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          <MoreButton {...list} />
        </>
      ) : (
        <p>Bạn không còn quyền xem danh sách sinh viên của lớp này.</p>
      )}
      {error && (
        <p className="catalog-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
