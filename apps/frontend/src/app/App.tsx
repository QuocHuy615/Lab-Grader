import { NavLink, Outlet, Link } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../features/auth/AuthProvider";

const navigation = [
  {
    to: "/",
    label: "Tổng quan",
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
      </svg>
    ),
  },
  {
    to: "/classes",
    label: "Lớp học",
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    to: "/labs",
    label: "Bài lab",
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z" />
        <path d="M6 6h10M6 10h10" />
      </svg>
    ),
  },
  {
    to: "/submissions",
    label: "Bài nộp",
    icon: (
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
    ),
  },
  {
    to: "/reviews",
    label: "Hàng chờ duyệt",
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </svg>
    ),
  },
];

const roleNames: Record<string, string> = {
  ta: "Trợ giảng",
  admin: "Quản trị viên",
  student: "Sinh viên",
};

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
      setLogoutError("Chưa đăng xuất được trên máy chủ.");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand-wrapper">
          <Link className="brand" to="/">
            <div className="brand-badge">&lt;/&gt;</div>
            <div className="brand-text">
              <span className="brand-title">LeeTKOB</span>
              <span className="brand-tagline">Lab Grader C++</span>
            </div>
          </Link>
        </div>

        <nav className="sidebar-nav" aria-label="Điều hướng chính">
          <span className="nav-group-label">HỆ THỐNG</span>
          {navigation.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `nav-link ${isActive ? "active" : ""}`
              }
            >
              <span className="nav-icon">{icon}</span>
              <span className="nav-label">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          {auth.session ? (
            <div className="sidebar-user-card">
              <div className="user-card-header">
                <div className="user-avatar-sm">
                  {auth.session.user.email[0]?.toUpperCase() ?? "U"}
                </div>
                <div className="user-details">
                  <div
                    className="user-email-truncate"
                    title={auth.session.user.email}
                  >
                    {auth.session.user.email}
                  </div>
                  <span
                    className={`role-badge-sm role-${auth.session.user.role}`}
                  >
                    {roleNames[auth.session.user.role] ||
                      auth.session.user.role}
                  </span>
                </div>
              </div>
              <button
                className="btn-sidebar-logout"
                type="button"
                disabled={loggingOut}
                onClick={() => void logout()}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                <span>{loggingOut ? "Đang thoát…" : "Đăng xuất"}</span>
              </button>
              {logoutError && (
                <p className="sidebar-error" role="alert">
                  {logoutError}
                </p>
              )}
            </div>
          ) : (
            <div className="sidebar-login-prompt">
              <div className="login-prompt-icon">
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                  <polyline points="10 17 15 12 10 7" />
                  <line x1="15" y1="12" x2="3" y2="12" />
                </svg>
              </div>
              <p className="login-prompt-text">
                Đăng nhập tài khoản TA để cấu hình bài lab.
              </p>
              <Link to="/login" className="btn btn-login-sidebar">
                Đăng nhập
              </Link>
            </div>
          )}

          <div className="sidebar-security-badge">
            <span className="dot" />
            <span>Sandbox g++ • TA Verified</span>
          </div>
        </div>
      </aside>

      <main id="main-content" className="main-viewport">
        <Outlet />
      </main>
    </div>
  );
}
