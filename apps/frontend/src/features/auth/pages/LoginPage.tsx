import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthProvider";

export function LoginPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await auth.login(email, password);
      setPassword("");
      navigate("/labs");
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Không thể đăng nhập. Vui lòng thử lại.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header className="page-header">
        <span className="eyebrow">LeeTKOB / Tài khoản</span>
        <h1>{auth.session ? "Phiên đăng nhập" : "Chào mừng trở lại."}</h1>
        <p>Đăng nhập để làm việc với lớp và bài lab của bạn.</p>
      </header>
      {auth.session ? (
        <section className="form-panel">
          <h2>{auth.session.user.email}</h2>
          <p>Vai trò: {auth.session.user.role}</p>
          <p>
            Phiên hết hạn lúc{" "}
            {new Date(auth.session.expiresAt).toLocaleTimeString("vi-VN")}.
          </p>
          <Link className="button" to="/labs">
            Đến bài lab
          </Link>
        </section>
      ) : (
        <form className="form-panel login-form" onSubmit={submit}>
          <label htmlFor="login-email">Email</label>
          <input
            id="login-email"
            type="email"
            autoComplete="username"
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <label htmlFor="login-password">Mật khẩu</label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button disabled={busy} type="submit">
            {busy ? "Đang đăng nhập…" : "Đăng nhập"}
          </button>
          <p className="form-hint">Tải lại trang sẽ yêu cầu đăng nhập lại.</p>
        </form>
      )}
    </>
  );
}
