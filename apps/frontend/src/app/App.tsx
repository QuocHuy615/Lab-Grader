import { NavLink, Outlet, Link, useLocation } from "react-router-dom";
import { useState, useRef, useEffect } from "react";
import {
  ChevronDown,
  LogOut,
  Users,
  BookOpen,
  CheckSquare,
} from "lucide-react";
import { useAuth } from "../features/auth/AuthProvider";
import type { Session } from "../features/auth/types";

const navigation = [
  {
    to: "/admin/classes",
    label: "Phân công trợ giảng",
    icon: <Users className="w-4 h-4 shrink-0" />,
  },
  {
    to: "/",
    label: "Tổng quan",
    section: "TỔNG QUAN",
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
    section: "KHÔNG GIAN HỌC",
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
    section: "KHÔNG GIAN HỌC",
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
    label: "Nộp bài C++",
    section: "THỰC HÀNH & CHẤM",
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
    section: "THỰC HÀNH & CHẤM",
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

const routeTitles: Record<string, string> = {
  "/": "Tổng quan hệ thống",
  "/classes": "Lớp học của bạn",
  "/admin/classes": "Phân công trợ giảng",
  "/labs": "Danh sách bài lab",
  "/labs/new": "Tạo bài lab",
  "/submissions": "Cổng nộp bài C++",
  "/reviews": "Hàng chờ TA Duyệt điểm",
};

function UserHeaderMenu({
  session,
  onLogout,
  loggingOut,
}: {
  session: Session;
  onLogout: () => Promise<void>;
  loggingOut: boolean;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleEscape);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const initial = session.user.email[0]?.toUpperCase() ?? "U";
  const roleLabel = roleNames[session.user.role] || session.user.role;

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-2 p-1 pl-1.5 pr-2.5 rounded-full hover:bg-slate-100 border border-slate-200/90 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-500/20 bg-white"
        aria-expanded={open}
        aria-haspopup="true"
        title={session.user.email}
      >
        <div className="w-8 h-8 rounded-full bg-emerald-700 text-white font-bold text-xs flex items-center justify-center shadow-xs shrink-0">
          {initial}
        </div>
        <div className="hidden sm:flex flex-col items-start text-left leading-tight">
          <span className="text-xs font-semibold text-slate-800 max-w-[130px] truncate">
            {session.user.email.split("@")[0]}
          </span>
          <span className="text-[10px] text-slate-500 font-medium">
            {roleLabel}
          </span>
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-64 bg-white rounded-lg shadow-xl border border-slate-200 py-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-700 text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-xs">
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <div
                className="text-xs font-bold text-slate-900 truncate"
                title={session.user.email}
              >
                {session.user.email}
              </div>
              <span
                className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-semibold role-badge-sm role-${session.user.role}`}
              >
                {roleLabel}
              </span>
            </div>
          </div>

          <div className="py-1">
            <Link
              to="/classes"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 hover:text-emerald-700 transition-colors"
            >
              <Users className="w-4 h-4 text-slate-400" />
              <span>Lớp học của bạn</span>
            </Link>
            <Link
              to="/labs"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 hover:text-emerald-700 transition-colors"
            >
              <BookOpen className="w-4 h-4 text-slate-400" />
              <span>Danh sách bài lab</span>
            </Link>
            {session.user.role === "ta" && (
              <Link
                to="/reviews"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 hover:text-emerald-700 transition-colors"
              >
                <CheckSquare className="w-4 h-4 text-slate-400" />
                <span>Hàng chờ duyệt điểm</span>
              </Link>
            )}
          </div>

          <div className="border-t border-slate-100 pt-1 mt-1">
            <button
              type="button"
              disabled={loggingOut}
              onClick={() => {
                setOpen(false);
                void onLogout();
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left font-medium"
            >
              <LogOut className="w-4 h-4 text-rose-500" />
              <span>{loggingOut ? "Đang thoát…" : "Đăng xuất"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function App() {
  const auth = useAuth();
  const visibleNavigation = navigation.filter(
    (item) =>
      item.to !== "/admin/classes" || auth.session?.user.role === "admin",
  );
  const location = useLocation();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  const currentTitle = routeTitles[location.pathname] || "LeeTKOB Lab Grader";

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
              <span className="brand-tagline">Lab Grader C++17</span>
            </div>
          </Link>
        </div>

        <nav className="sidebar-nav" aria-label="Điều hướng chính">
          <span className="nav-group-label">HỆ THỐNG</span>
          {visibleNavigation.map(({ to, label, icon }) => (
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
          {logoutError && (
            <p className="sidebar-error" role="alert">
              {logoutError}
            </p>
          )}
          <div className="sidebar-security-badge">
            <span className="dot" />
            <span>Sandbox g++ • TA Verified</span>
          </div>
        </div>
      </aside>

      <div className="app-main-container">
        {/* Top Navbar */}
        <header className="app-topbar">
          <div className="topbar-breadcrumb">
            <span className="breadcrumb-root">LeeTKOB</span>
            <span className="breadcrumb-sep">/</span>
            <span className="breadcrumb-current">{currentTitle}</span>
          </div>

          <div className="topbar-right">
            <div className="system-status-indicator">
              <span className="live-status-dot" />
              <span className="status-label">
                Sandbox: <strong>C++17 Active</strong>
              </span>
            </div>

            {auth.session ? (
              <UserHeaderMenu
                session={auth.session}
                onLogout={logout}
                loggingOut={loggingOut}
              />
            ) : (
              <Link to="/login" className="btn btn-primary btn-sm">
                Đăng nhập
              </Link>
            )}
          </div>
        </header>

        <main id="main-content" className="main-viewport">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
import "./shell.css";
