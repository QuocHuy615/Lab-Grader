import { NavLink, Outlet } from "react-router-dom";

const navigation = [
  ["/", "Tổng quan"],
  ["/classes", "Lớp học"],
  ["/labs", "Bài lab"],
  ["/submissions", "Bài nộp"],
  ["/reviews", "Hàng chờ duyệt"],
  ["/login", "Tài khoản"],
];

export function App() {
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
