import { NavLink, Outlet } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../features/auth/AuthProvider";

const navigation = [
  ["/", "Tổng quan"],
  ["/classes", "Lớp học"],
  ["/labs", "Bài lab"],
  ["/submissions", "Bài nộp"],
  ["/reviews", "Hàng chờ duyệt"],
  ["/login", "Tài khoản"],
];

export function App() {
  const auth = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  async function logout() {
    setLoggingOut(true);
    setLogoutError("");
    try {
      await auth.logout();
    } catch {
      setLogoutError("Chưa đăng xuất được trên máy chủ. Vui lòng thử lại.");
    } finally {
      setLoggingOut(false);
    }
  }
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <NavLink className="brand" to="/">
          LeeTKOB<span>Không gian lab C++</span>
        </NavLink>
        <nav aria-label="Điều hướng chính">
          {navigation.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === "/"}>
              {label}
            </NavLink>
          ))}
        </nav>
        {auth.session && (
          <div className="session-box">
            <p>{auth.session.user.email}</p>
            <span>{auth.session.user.role}</span>
            <button
              className="secondary-button"
              type="button"
              disabled={loggingOut}
              onClick={() => void logout()}
            >
              {loggingOut ? "Đang đăng xuất…" : "Đăng xuất"}
            </button>
            {logoutError && <p role="alert">{logoutError}</p>}
          </div>
        )}
        <p className="sidebar-note">
          Kết quả soát ràng buộc cần được TA duyệt trước khi công bố.
        </p>
      </aside>
      <main id="main-content">
        <Outlet />
      </main>
    </div>
  );
}
