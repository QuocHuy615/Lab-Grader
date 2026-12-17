import { NavLink, Outlet, Link, useMatches } from "react-router-dom";
import { useState, useRef, useEffect } from "react";
import {
  ChevronDown,
  LogOut,
  Users,
  BookOpen,
  CheckSquare,
  LayoutGrid,
  Code2,
  PanelLeftClose,
  PanelLeftOpen,
  History,
  UserCog,
  CircleUserRound,
} from "lucide-react";
import { useAuth } from "../features/auth/AuthProvider";
import type { Session } from "../features/auth/types";
import { ThemeToggle } from "../components/ui/theme-toggle";
import logoUrl from "../assets/logo.png";
import "./shell.css";

type UserRole = Session["user"]["role"];

const navigation: {
  to: string;
  label: string;
  icon: React.ReactNode;
  roles?: readonly UserRole[];
}[] = [
  {
    to: "/admin/classes",
    label: "Phân công trợ giảng",
    icon: <Users className="w-4 h-4 shrink-0" />,
    roles: ["admin"],
  },
  {
    to: "/admin/users",
    label: "Quản lý tài khoản",
    icon: <UserCog className="w-4 h-4 shrink-0" />,
    roles: ["admin"],
  },
  {
    to: "/",
    label: "Overview",
    icon: <LayoutGrid className="w-4 h-4 shrink-0" />,
  },
  {
    to: "/classes",
    label: "Lớp học",
    icon: <Users className="w-4 h-4 shrink-0" />,
    roles: ["student", "ta"],
  },
  {
    to: "/labs",
    label: "Bài lab",
    icon: <BookOpen className="w-4 h-4 shrink-0" />,
    roles: ["student", "ta"],
  },
  {
    to: "/submissions",
    label: "Nộp bài C++",
    icon: <Code2 className="w-4 h-4 shrink-0" />,
    roles: ["student"],
  },
  {
    to: "/submissions/history",
    label: "Lịch sử bài nộp",
    icon: <History className="w-4 h-4 shrink-0" />,
    roles: ["student"],
  },
  {
    to: "/reviews",
    label: "Hàng chờ duyệt",
    icon: <CheckSquare className="w-4 h-4 shrink-0" />,
    roles: ["ta"],
  },
];

const envStatus = [
  {
    label: "g++12 -O2",
    value: "Active",
    color: "#22c55e",
  },
  {
    label: "Docker Sandbox",
    value: "256MB",
    color: "#38bdf8",
  },
  {
    label: "Test ẩn",
    value: "Private",
    color: "#a855f7",
  },
  {
    label: "Giới hạn CPU",
    value: "1.0s",
    color: "#eab308",
  },
];

const roleNames: Record<string, string> = {
  ta: "Trợ giảng",
  admin: "Quản trị viên",
  student: "Sinh viên",
};

function AppBrand({ compact = false }: { compact?: boolean }) {
  return (
    <Link className="brand" to="/" aria-label="LeeTKOB – Trang tổng quan">
      <img src={logoUrl} alt="" className="brand-logo-img" />
      {!compact && <span className="brand-title">LeeTKOB</span>}
    </Link>
  );
}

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

  const displayName =
    session.user.fullName?.trim() || session.user.email.split("@")[0];
  const initial = (
    displayName[0] ??
    session.user.email[0] ??
    "U"
  ).toUpperCase();
  const roleLabel = roleNames[session.user.role] || session.user.role;

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={
          "flex items-center gap-2 p-1 pl-1.5 pr-2.5 rounded-full hover:bg-slate-100 " +
          "border border-slate-200/90 transition-all cursor-pointer " +
          "focus:outline-none focus:ring-2 focus:ring-emerald-500/20 bg-white"
        }
        aria-expanded={open}
        aria-haspopup="true"
        title={session.user.email}
      >
        <div
          className={
            "w-8 h-8 rounded-full bg-emerald-600 text-white font-bold text-xs flex " +
            "items-center justify-center shadow-xs shrink-0"
          }
        >
          {initial}
        </div>
        <div className="hidden sm:flex flex-col items-start text-left leading-tight">
          <span className="text-xs font-semibold text-slate-800 max-w-[140px] truncate">
            {displayName}
          </span>
          <span className="text-[10px] text-slate-500 font-medium">
            {session.user.userCode
              ? `${session.user.userCode} · ${roleLabel}`
              : roleLabel}
          </span>
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          className={
            "absolute right-0 mt-2 w-64 bg-white rounded-lg shadow-xl border " +
            "border-slate-200 py-1.5 z-50 animate-in fade-in slide-in-from-top-1 " +
            "duration-150"
          }
        >
          <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-3">
            <div
              className={
                "w-10 h-10 rounded-full bg-emerald-600 text-white font-bold text-sm flex " +
                "items-center justify-center shrink-0 shadow-xs"
              }
            >
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <div
                className="text-xs font-bold text-slate-900 truncate"
                title={displayName}
              >
                {displayName}
              </div>
              <div
                className="text-[11px] text-slate-500 truncate"
                title={session.user.email}
              >
                {session.user.userCode
                  ? `${session.user.userCode} · ${session.user.email}`
                  : session.user.email}
              </div>
              <span
                className={
                  "inline-block mt-1 px-2 py-0.5 rounded text-[10px] " +
                  `font-semibold role-badge-sm role-${session.user.role}`
                }
              >
                {roleLabel}
              </span>
            </div>
          </div>

          <div className="py-1">
            <Link
              to="/profile"
              onClick={() => setOpen(false)}
              className={
                "flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 " +
                "hover:bg-slate-50 hover:text-emerald-700 transition-colors"
              }
            >
              <CircleUserRound className="w-4 h-4 text-slate-400" />
              <span>Trang cá nhân</span>
            </Link>
            {(session.user.role === "student" ||
              session.user.role === "ta") && (
              <>
                <Link
                  to="/classes"
                  onClick={() => setOpen(false)}
                  className={
                    "flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 " +
                    "hover:bg-slate-50 hover:text-emerald-700 transition-colors"
                  }
                >
                  <Users className="w-4 h-4 text-slate-400" />
                  <span>Lớp học của bạn</span>
                </Link>
                <Link
                  to="/labs"
                  onClick={() => setOpen(false)}
                  className={
                    "flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 " +
                    "hover:bg-slate-50 hover:text-emerald-700 transition-colors"
                  }
                >
                  <BookOpen className="w-4 h-4 text-slate-400" />
                  <span>Danh sách bài lab</span>
                </Link>
              </>
            )}
            {session.user.role === "admin" && (
              <>
                <Link
                  to="/admin/classes"
                  onClick={() => setOpen(false)}
                  className={
                    "flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 " +
                    "hover:bg-slate-50 hover:text-emerald-700 transition-colors"
                  }
                >
                  <Users className="w-4 h-4 text-slate-400" />
                  <span>Phân công trợ giảng</span>
                </Link>
                <Link
                  to="/admin/users"
                  onClick={() => setOpen(false)}
                  className={
                    "flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 " +
                    "hover:bg-slate-50 hover:text-emerald-700 transition-colors"
                  }
                >
                  <UserCog className="w-4 h-4 text-slate-400" />
                  <span>Quản lý tài khoản</span>
                </Link>
              </>
            )}
            {session.user.role === "ta" && (
              <Link
                to="/reviews"
                onClick={() => setOpen(false)}
                className={
                  "flex items-center gap-2.5 px-4 py-2 text-xs text-slate-700 " +
                  "hover:bg-slate-50 hover:text-emerald-700 transition-colors"
                }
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
              className={
                "w-full flex items-center gap-2.5 px-4 py-2 text-xs text-rose-600 " +
                "hover:bg-rose-50 transition-colors cursor-pointer text-left font-medium"
              }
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
  const role = auth.session?.user.role;
  const showSidebar = useMatches().some(({ handle }) => handle === "sidebar");
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("leetkob_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });

  const toggleSidebar = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("leetkob_sidebar_collapsed", String(next));
      } catch {
        // ignore storage error
      }
      return next;
    });
  };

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

  const shellClass = showSidebar
    ? `app-shell has-sidebar${collapsed ? " sidebar-collapsed" : ""}`
    : "app-shell";

  return (
    <div className={shellClass}>
      <header className="app-topbar">
        <div className="topbar-left">
          {showSidebar ? (
            <SidebarToggle
              collapsed={collapsed}
              onClick={toggleSidebar}
              className="topbar-toggle-btn"
            />
          ) : (
            <AppBrand />
          )}

          <nav className="topbar-nav" aria-label="Điều hướng chính">
            <NavLink
              className="topbar-nav-link"
              to={role === "admin" ? "/admin/classes" : "/classes"}
            >
              Lớp học
            </NavLink>
            {role !== "admin" && (
              <NavLink className="topbar-nav-link" to="/labs">
                Bài lab
              </NavLink>
            )}
          </nav>
        </div>

        <div className="topbar-right">
          <div className="system-status-indicator">
            <span className="live-status-dot" />
            <span className="status-label">
              Sandbox: <strong>C++17 Active</strong>
            </span>
          </div>

          <ThemeToggle />

          {auth.session ? (
            <UserHeaderMenu
              session={auth.session}
              onLogout={logout}
              loggingOut={loggingOut}
            />
          ) : (
            <>
              <Link to="/login" className="btn btn-primary btn-sm">
                Đăng nhập
              </Link>
              <CircleUserRound
                className="topbar-guest-avatar"
                aria-hidden="true"
              />
            </>
          )}
        </div>
      </header>

      {showSidebar && (
        <AppSidebar
          role={role}
          collapsed={collapsed}
          onToggle={toggleSidebar}
        />
      )}

      <main id="main-content" className="main-viewport">
        {logoutError && (
          <p className="app-logout-error" role="alert">
            {logoutError}
          </p>
        )}
        <Outlet />
      </main>
    </div>
  );
}

function SidebarToggle({
  collapsed,
  onClick,
  className,
}: {
  collapsed: boolean;
  onClick: () => void;
  className: string;
}) {
  const label = collapsed
    ? "Mở rộng thanh điều hướng"
    : "Thu gọn thanh điều hướng";

  return (
    <button
      type="button"
      onClick={onClick}
      className={className}
      title={label}
      aria-label={label}
      aria-expanded={!collapsed}
      aria-controls="app-sidebar"
    >
      {collapsed ? (
        <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
      ) : (
        <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
      )}
    </button>
  );
}

function AppSidebar({
  role,
  collapsed,
  onToggle,
}: {
  role: UserRole | undefined;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const visibleNavigation = navigation.filter(
    (item) => !item.roles || (role !== undefined && item.roles.includes(role)),
  );

  return (
    <aside
      id="app-sidebar"
      className={`sidebar ${collapsed ? "collapsed" : ""}`}
    >
      <div className="sidebar-brand-wrapper">
        <AppBrand compact={collapsed} />
        <SidebarToggle
          collapsed={collapsed}
          onClick={onToggle}
          className="sidebar-collapse-trigger"
        />
      </div>

      <nav className="sidebar-nav" aria-label="Điều hướng bên">
        <div className="sidebar-section-header">
          {!collapsed && <span>Navigation</span>}
        </div>

        <div className="sidebar-nav-list">
          {visibleNavigation.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/" || to === "/submissions"}
              className={({ isActive }) =>
                `sidebar-nav-item ${isActive ? "active" : ""}`
              }
              title={collapsed ? label : undefined}
              aria-label={label}
            >
              <span className="sidebar-item-icon">{icon}</span>
              {!collapsed && (
                <span className="sidebar-item-label">{label}</span>
              )}
            </NavLink>
          ))}
        </div>

        {/* Environment Status Section */}
        <div className="sidebar-section-header sidebar-section-mt">
          {!collapsed && <span>Environment</span>}
        </div>

        <div className="sidebar-status-list">
          {envStatus.map((item) => (
            <div
              key={item.label}
              className="sidebar-status-row"
              title={`${item.label}: ${item.value}`}
            >
              <span
                className="sidebar-status-dot"
                style={{ backgroundColor: item.color }}
              />
              {!collapsed && (
                <>
                  <span className="sidebar-status-name">{item.label}</span>
                  <span className="sidebar-status-val">{item.value}</span>
                </>
              )}
            </div>
          ))}
        </div>
      </nav>

      <div className="sidebar-footer">
        <div
          className="sidebar-security-badge"
          title="Sandbox g++ • TA Verified"
        >
          <span className="dot" />
          {!collapsed && <span>Sandbox g++ • TA Verified</span>}
        </div>
      </div>
    </aside>
  );
}
