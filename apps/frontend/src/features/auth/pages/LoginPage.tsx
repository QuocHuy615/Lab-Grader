import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthProvider";
import logoUrl from "../../../assets/logo.png";
import "../login.css";
import { loginDestination } from "../login.destination";

export function LoginPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const session = await auth.login(email.trim(), password);
      setPassword("");
      const returnTo: unknown = location.state?.returnTo;
      navigate(loginDestination(session.user.role, returnTo));
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Không thể đăng nhập. Vui lòng kiểm tra lại email hoặc mật khẩu.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await auth.logout();
    } catch {
      setError("Không thể đăng xuất từ máy chủ. Đã làm sạch phiên cục bộ.");
      auth.clear();
    } finally {
      setLoggingOut(false);
    }
  }

  function handleDemoEmail(demoEmail: string) {
    setEmail(demoEmail);
    setError("");
  }

  const roleLabels: Record<string, string> = {
    ta: "Trợ giảng",
    admin: "Quản trị viên",
    student: "Sinh viên",
  };

  return (
    <div className="auth-page">
      <div className="auth-background-decorations">
        <div className="auth-blob blob-1" />
        <div className="auth-blob blob-2" />
      </div>

      <header className="auth-top-nav">
        <Link to="/" className="back-home-link">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          <span>Trang chủ LeeTKOB</span>
        </Link>
      </header>

      <main className="auth-content">
        <div className="auth-card">
          <div className="auth-card-header">
            <div className="inline-flex items-center justify-center gap-2">
              <img src={logoUrl} alt="LeeTKOB" className="auth-logo-img" />
              <span className="logo-text">LeeTKOB</span>
            </div>
            <h1>
              {auth.session ? "Thông tin tài khoản" : "Đăng nhập hệ thống"}
            </h1>
            <p className="auth-subtitle">
              {auth.session
                ? "Bạn đang có một phiên làm việc hợp lệ trong hệ thống."
                : "Hệ thống quản lý, nộp và chấm điểm bài thực hành C++"}
            </p>
          </div>

          {auth.session ? (
            <div className="auth-session-details">
              <div className="user-profile-summary">
                <div className="user-avatar-large">
                  {(
                    auth.session.user.fullName?.trim()[0] ??
                    auth.session.user.email[0] ??
                    "U"
                  ).toUpperCase()}
                </div>
                <div className="user-meta">
                  <div className="user-email">
                    {auth.session.user.fullName || auth.session.user.email}
                  </div>
                  {auth.session.user.fullName && (
                    <div className="text-xs text-slate-500">
                      {auth.session.user.email}
                    </div>
                  )}
                  <span className={`role-pill role-${auth.session.user.role}`}>
                    {roleLabels[auth.session.user.role] ||
                      auth.session.user.role}
                  </span>
                </div>
              </div>

              <div className="session-info-grid">
                <div className="info-item">
                  <span className="info-label">Mã số:</span>
                  <span className="info-value font-mono">
                    {auth.session.user.userCode || auth.session.user.userId}
                  </span>
                </div>
                <div className="info-item">
                  <span className="info-label">Lớp được gán:</span>
                  <span className="info-value">
                    {auth.session.user.classIds.length > 0
                      ? auth.session.user.classIds.join(", ")
                      : "Chưa phân lớp"}
                  </span>
                </div>
                <div className="info-item">
                  <span className="info-label">Phiên hết hạn vào:</span>
                  <span className="info-value">
                    {new Date(auth.session.expiresAt).toLocaleTimeString(
                      "vi-VN",
                      {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      },
                    )}
                  </span>
                </div>
              </div>

              <div className="auth-actions">
                <Link to="/labs" className="btn btn-primary btn-block">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z" />
                    <path d="M6 6h10M6 10h10" />
                  </svg>
                  <span>Đi tới trang Quản lý Lab</span>
                </Link>
                <button
                  type="button"
                  className="btn btn-outline btn-block"
                  disabled={loggingOut}
                  onClick={() => void handleLogout()}
                >
                  {loggingOut ? "Đang đăng xuất…" : "Đăng xuất tài khoản"}
                </button>
              </div>
            </div>
          ) : (
            <form className="auth-form" onSubmit={submit}>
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

              <div className="form-group">
                <label htmlFor="login-email">Địa chỉ Email</label>
                <div className="input-with-icon">
                  <span className="input-icon">
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                      <polyline points="22,6 12,13 2,6" />
                    </svg>
                  </span>
                  <input
                    id="login-email"
                    type="email"
                    placeholder="ví dụ: ta1@leetkob.test"
                    autoComplete="username"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    style={{ paddingLeft: "44px", paddingRight: "44px" }}
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="login-password">Mật khẩu</label>
                <div className="input-with-icon">
                  <span className="input-icon">
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  </span>
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Nhập mật khẩu tài khoản"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    style={{ paddingLeft: "44px", paddingRight: "44px" }}
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={
                      showPassword ? "Ẩn mật khẩu" : "Hiển thị mật khẩu"
                    }
                  >
                    {showPassword ? (
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                        <line x1="1" y1="1" x2="23" y2="23" />
                      </svg>
                    ) : (
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <div className="demo-accounts-hint">
                <span className="hint-label">Điền nhanh email mẫu:</span>
                <div className="demo-chips">
                  <button
                    type="button"
                    className="demo-chip chip-ta"
                    onClick={() => handleDemoEmail("ta1@leetkob.test")}
                  >
                    TA 1
                  </button>
                  <button
                    type="button"
                    className="demo-chip chip-ta"
                    onClick={() => handleDemoEmail("ta2@leetkob.test")}
                  >
                    TA 2
                  </button>
                  <button
                    type="button"
                    className="demo-chip chip-student"
                    onClick={() => handleDemoEmail("student1@leetkob.test")}
                  >
                    Sinh viên 1
                  </button>
                  <button
                    type="button"
                    className="demo-chip chip-admin"
                    onClick={() => handleDemoEmail("admin@leetkob.test")}
                  >
                    Admin
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={busy}
              >
                {busy ? (
                  <>
                    <span className="spinner" />
                    <span>Đang xác thực…</span>
                  </>
                ) : (
                  <>
                    <span>Đăng nhập</span>
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <line x1="5" y1="12" x2="19" y2="12" />
                      <polyline points="12 5 19 12 12 19" />
                    </svg>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
